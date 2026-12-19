/* M.A.X. v3.0 — Mobile-HD Whisper Voice Input (APK-Safe + Double-Tap Lock + Network Timeout) */

(function () {
  'use strict';

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const IS_MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

  let currentLang = 'en-IN';
  let commandCallback = null;
  let active = false;
  let starting = false;
  let startToken = 0;
  let prevOrbLabel = 'READY';

  let mediaStream = null;
  let mediaRecorder = null;
  let audioChunks = [];
  let audioCtx = null;
  let vadInterval = null;
  let maxTimer = null;
  let cancelUpload = false;
  let hasSpoken = false;
  let recognition = null;

  try {
    currentLang = localStorage.getItem('MAX_LANG_CODE') || 'en-IN';
  } catch (_) {}

  const HALLUCINATION_RE = /^(?:thank you\.?|thanks for watching\.?|you|bye\.?|subtitles.*|mbc.*|\.+|\s*)$/i;

  function setOrbText(text) {
    const el = document.getElementById('orb-label');
    if (el) el.textContent = text;
  }

  function setLang(langCode) {
    if (langCode && typeof langCode === 'string') currentLang = langCode.trim();
  }

  function getLang() {
    return currentLang;
  }

  function isSupported() {
    return Boolean((navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder) || SpeechRec);
  }

  function dispatch(text) {
    const clean = String(text || '').trim();
    if (!clean || HALLUCINATION_RE.test(clean) || typeof commandCallback !== 'function') return;
    const stripped = clean.replace(/^\b(?:hey\s+)?max\b[,\s]*/i, '').trim() || clean;
    commandCallback(stripped, 'voice');
  }

  function resetUI() {
    active = false;
    starting = false;
    if (!window.MAX_VOICE?.isSpeaking?.()) {
      window.MAX_UI?.setState(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
      setOrbText(prevOrbLabel || 'READY');
    }
  }

  function cleanupAudioHardware() {
    if (vadInterval) { clearInterval(vadInterval); vadInterval = null; }
    if (maxTimer) { clearTimeout(maxTimer); maxTimer = null; }
    if (audioCtx) {
      try { audioCtx.close(); } catch (_) {}
      audioCtx = null;
    }
    if (mediaStream) {
      try { mediaStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
      mediaStream = null;
    }
    mediaRecorder = null;
  }

  function pickMimeType() {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return { mime: '', ext: 'webm' };
    const options = [
      { mime: 'audio/webm;codecs=opus', ext: 'webm' },
      { mime: 'audio/mp4', ext: 'mp4' },
      { mime: 'audio/webm', ext: 'webm' },
      { mime: 'audio/ogg;codecs=opus', ext: 'ogg' }
    ];
    for (const o of options) {
      if (MediaRecorder.isTypeSupported(o.mime)) return o;
    }
    return { mime: '', ext: 'webm' };
  }

  async function transcribeWithWhisper(blob, ext) {
    const proxyBase = window.MAX_AI?.getProxyUrl?.() || '';
    if (!proxyBase) return '';

    const savedLang = window.MAX_AI?.getLanguage?.() || { name: 'English', code: currentLang };
    const langParam = savedLang.name.toLowerCase() === 'tenglish' ? 'auto' : (savedLang.code || currentLang || 'en-IN');

    setOrbText('UNDERSTANDING...');
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);

    try {
      const res = await fetch(
        `${proxyBase}/stt?lang=${encodeURIComponent(langParam)}&ext=${encodeURIComponent(ext)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': blob.type || 'audio/webm' },
          signal: controller.signal,
          body: blob
        }
      );
      clearTimeout(timeoutId);

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.MAX_UI?.addAuditLog(`HD Voice warning: ${data.error || `HTTP ${res.status}`}`, 'warn');
        return '';
      }
      const text = String(data.text || '').trim();
      if (text && !HALLUCINATION_RE.test(text)) {
        window.MAX_UI?.addAuditLog(
          `Voice Input OK: Whisper HD${IS_MOBILE ? ' Mobile' : ''} (${langParam}) [Slot #${data.keySlot || 1}]`,
          'safe'
        );
        return text;
      }
      window.MAX_UI?.addAuditLog('Mic heard no clear speech — tap Mic and speak closer.', 'warn');
      return '';
    } catch (err) {
      clearTimeout(timeoutId);
      const msg = err?.name === 'AbortError' ? 'Voice upload timeout (20s)' : (err?.message || 'network');
      window.MAX_UI?.addAuditLog(`HD Voice error: ${msg}`, 'warn');
      return '';
    }
  }

  async function startWhisperRecording() {
    if (starting) return false;
    starting = true;
    const myToken = ++startToken;

    const { mime, ext } = pickMimeType();
    cancelUpload = false;
    hasSpoken = false;
    audioChunks = [];

    if (IS_MOBILE) {
      await new Promise((r) => setTimeout(r, 150));
    }

    if (myToken !== startToken) {
      starting = false;
      return false;
    }

    // Android fix: echoCancellation:false keeps crisp HD wideband mic instead of 8kHz call mode
    const audioConstraints = IS_MOBILE
      ? {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: true,
          channelCount: 1
        }
      : {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        };

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
    } catch (err) {
      window.MAX_UI?.addMessage(
        'alert',
        'Microphone permission blocked! App Settings / Browser Lock icon lo Microphone -> Allow cheyandi.'
      );
      window.MAX_UI?.addAuditLog(`Mic denied: ${err?.name || 'permission'}`, 'danger');
      resetUI();
      return false;
    }

    // If user hit Stop while getUserMedia was resolving, immediately release mic
    if (myToken !== startToken) {
      cleanupAudioHardware();
      resetUI();
      return false;
    }

    try {
      const recOpts = mime ? { mimeType: mime, audioBitsPerSecond: 128000 } : { audioBitsPerSecond: 128000 };
      mediaRecorder = new MediaRecorder(mediaStream, recOpts);
    } catch (_) {
      try {
        mediaRecorder = mime ? new MediaRecorder(mediaStream, { mimeType: mime }) : new MediaRecorder(mediaStream);
      } catch (__) {
        cleanupAudioHardware();
        starting = false;
        return startBrowserFallback();
      }
    }

    starting = false;
    active = true;
    window.MAX_UI?.setState('listening');
    setOrbText(IS_MOBILE ? 'LISTENING HD...' : 'LISTENING (HD)...');

    const startTime = Date.now();
    let lastSoundTime = startTime;
    let loudFrames = 0;
    let ambientSamples = [];
    let noiseFloor = 0.014;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }

      const source = audioCtx.createMediaStreamSource(mediaStream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);

      const dataArr = new Uint8Array(analyser.fftSize);
      const silenceStopMs = IS_MOBILE ? 1550 : 1300;

      vadInterval = setInterval(() => {
        if (!active || !mediaRecorder || mediaRecorder.state !== 'recording') return;
        analyser.getByteTimeDomainData(dataArr);
        let sum = 0;
        for (let i = 0; i < dataArr.length; i += 1) {
          const v = (dataArr[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / dataArr.length);
        const now = Date.now();

        if (now - startTime < 350) {
          ambientSamples.push(rms);
          const avg = ambientSamples.reduce((a, b) => a + b, 0) / ambientSamples.length;
          noiseFloor = Math.max(0.012, Math.min(0.06, avg * 1.8 + 0.008));
          return;
        }

        if (rms > noiseFloor) {
          loudFrames += 1;
          lastSoundTime = now;
          if (loudFrames >= 2 && !hasSpoken) {
            hasSpoken = true;
            setOrbText('HEARING YOU...');
          }
        }

        if (hasSpoken && now - lastSoundTime > silenceStopMs) {
          finishWhisperRecording(false);
        } else if (!hasSpoken && now - startTime > 6500) {
          window.MAX_UI?.addAuditLog('Mic heard no speech — tap Mic and speak closer.', 'warn');
          finishWhisperRecording(true);
        }
      }, 90);
    } catch (_) {
      hasSpoken = true;
    }

    maxTimer = setTimeout(() => {
      if (active) finishWhisperRecording(false);
    }, 15000);

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      const shouldSkip = cancelUpload || !audioChunks.length;
      const recordedBlob = new Blob(audioChunks, { type: mime || 'audio/webm' });
      cleanupAudioHardware();

      if (shouldSkip || recordedBlob.size < 600) {
        resetUI();
        return;
      }

      const transcript = await transcribeWithWhisper(recordedBlob, ext);
      resetUI();
      if (transcript) dispatch(transcript);
    };

    mediaRecorder.start();
    return true;
  }

  function finishWhisperRecording(abortWithoutSend) {
    cancelUpload = Boolean(abortWithoutSend);
    active = false;
    starting = false;
    if (vadInterval) { clearInterval(vadInterval); vadInterval = null; }
    if (maxTimer) { clearTimeout(maxTimer); maxTimer = null; }
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      try {
        mediaRecorder.stop();
        return;
      } catch (_) {}
    }
    cleanupAudioHardware();
    resetUI();
  }

  function startBrowserFallback() {
    if (!SpeechRec) {
      window.MAX_UI?.addMessage('alert', 'Offline voice recognition unavailable here. Connect to internet for HD Whisper Voice.');
      resetUI();
      return false;
    }

    let finalText = '';
    let interimText = '';
    let sent = false;

    const rec = new SpeechRec();
    rec.lang = currentLang || 'en-IN';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 3;

    recognition = rec;
    active = true;

    rec.onstart = () => {
      window.MAX_UI?.setState('listening');
      setOrbText(`LISTENING OFFLINE (${rec.lang})...`);
    };
    rec.onresult = (event) => {
      interimText = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const part = res[0]?.transcript || '';
        if (res.isFinal) finalText += `${part} `;
        else interimText += part;
      }
      const preview = (interimText || finalText).trim();
      if (preview) setOrbText(`"${preview.slice(0, 32)}"`);
    };
    rec.onerror = (e) => {
      if (e?.error !== 'aborted') {
        window.MAX_UI?.addAuditLog(`Offline mic error: ${e?.error || 'unknown'}`, 'warn');
      }
      recognition = null;
      resetUI();
    };
    rec.onend = () => {
      const captured = (finalText || interimText).trim();
      recognition = null;
      resetUI();
      if (captured && !sent) {
        sent = true;
        dispatch(captured);
      }
    };

    try {
      rec.start();
      return true;
    } catch (_) {
      recognition = null;
      resetUI();
      return false;
    }
  }

  function start() {
    if (starting) return false;
    window.MAX_VOICE?.stop?.();

    if (active && mediaRecorder && mediaRecorder.state === 'recording') {
      hasSpoken = true;
      finishWhisperRecording(false);
      return false;
    }
    if (active && recognition) {
      stop();
      return false;
    }

    const orbEl = document.getElementById('orb-label');
    if (orbEl && orbEl.textContent && !/LISTENING|HEARING|UNDERSTANDING/.test(orbEl.textContent)) {
      prevOrbLabel = orbEl.textContent;
    }

    const proxyBase = window.MAX_AI?.getProxyUrl?.() || '';
    const canUseWhisper = Boolean(
      navigator.onLine &&
      proxyBase &&
      navigator.mediaDevices &&
      navigator.mediaDevices.getUserMedia &&
      window.MediaRecorder
    );

    if (canUseWhisper) {
      startWhisperRecording();
      return true;
    }
    return startBrowserFallback();
  }

  function stop() {
    startToken += 1;
    starting = false;
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      finishWhisperRecording(true);
      return;
    }
    if (recognition) {
      try { recognition.abort(); } catch (_) {}
      recognition = null;
    }
    cleanupAudioHardware();
    resetUI();
  }

  function toggle() {
    return start();
  }

  window.MAX_VOICE_IN = {
    start,
    stop,
    toggle,
    setLang,
    getLang,
    isActive: () => active || starting,
    isSupported,
    onCommand(cb) {
      commandCallback = cb;
    }
  };
})();