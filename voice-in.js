/* M.A.X. v6.0 — Continuous HD Voice Input (Vocal Bandpass Noise Gate + 60s Capture + Web/APK Guard) */

(function () {
  'use strict';

  const FALLBACK_PROXY = 'https://max-ai-proxy.purnasekhar948.workers.dev';
  const CALIBRATION_MS = 400;
  const VAD_TICK_MS = 90;
  const REQUIRED_VOCAL_FRAMES = 4;   // 360ms continuous human voice to ignore random clicks
  const SILENCE_HANGOVER_MS = 2800;  // 2.8s natural breathing/thinking pause allowed
  const NO_SPEECH_TIMEOUT_MS = 10000;
  const MAX_RECORD_MS = 60000;       // Speak continuously up to 60 seconds

  const isNativeAPK = Boolean(window.Capacitor?.isNativePlatform?.());

  let commandHandler = null;
  let active = false;
  let currentLang = localStorage.getItem('MAX_LANG_CODE') || 'en-IN';

  let mediaStream = null;
  let mediaRecorder = null;
  let audioCtx = null;
  let vadInterval = null;
  let maxTimer = null;
  let audioChunks = [];
  let hasSpoken = false;
  let manualSendRequested = false;
  let cancelRequested = false;
  let sttAbortController = null;
  let fallbackSpeechRec = null;

  function getProxyBase() {
    const base = window.MAX_AI?.getProxyUrl?.() || FALLBACK_PROXY;
    return String(base).replace(/\/+$/, '');
  }

  function setStatusText(text) {
    const el = document.getElementById('orb-label');
    if (el) el.textContent = text;
  }

  function setLang(code) {
    const clean = String(code || 'en-IN').trim();
    currentLang = clean || 'en-IN';
  }

  function getLang() {
    return currentLang;
  }

  function isActive() {
    return active;
  }

  function onCommand(cb) {
    if (typeof cb === 'function') commandHandler = cb;
  }

  function emitTranscript(text, source = 'voice') {
    const clean = String(text || '').trim();
    if (!clean) return;
    if (typeof commandHandler === 'function') {
      commandHandler(clean, source);
    }
  }

  function cleanupMedia() {
    if (vadInterval) {
      clearInterval(vadInterval);
      vadInterval = null;
    }
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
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

  function resetToIdle() {
    active = false;
    cleanupMedia();
    setStatusText('READY');
    if (!window.MAX_VOICE?.isSpeaking?.()) {
      window.MAX_UI?.setState?.(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
    }
  }

  function pickMimeType() {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus'
    ];
    for (const mime of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      } catch (_) {}
    }
    return '';
  }

  function extFromMime(mime) {
    if (/mp4/i.test(mime)) return 'mp4';
    if (/ogg/i.test(mime)) return 'ogg';
    return 'webm';
  }

  async function transcribeBlob(blob, mimeType) {
    if (!blob || blob.size < 650) {
      window.MAX_UI?.addAuditLog('Mic audio too short — tap mic and speak clearly.', 'warn');
      return '';
    }

    setStatusText('TRANSCRIBING...');
    window.MAX_UI?.setState?.('thinking');

    if (sttAbortController) {
      try { sttAbortController.abort(); } catch (_) {}
    }
    sttAbortController = new AbortController();
    const timeoutId = setTimeout(() => sttAbortController?.abort(), 16000);

    try {
      const ext = extFromMime(mimeType);
      const langParam = encodeURIComponent(currentLang || 'en-IN');
      const url = `${getProxyBase()}/stt?ext=${ext}&lang=${langParam}`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': mimeType || 'audio/webm' },
        body: blob,
        signal: sttAbortController.signal
      });
      clearTimeout(timeoutId);

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        window.MAX_UI?.addAuditLog(`HD Voice STT error: ${data.error || res.status}`, 'warn');
        return '';
      }
      return String(data.text || '').trim();
    } catch (err) {
      clearTimeout(timeoutId);
      if (err?.name !== 'AbortError') {
        window.MAX_UI?.addAuditLog(`Voice upload failed: ${err?.message || 'network'}`, 'warn');
      }
      return '';
    } finally {
      sttAbortController = null;
    }
  }

  function finishWhisperRecording(shouldCancel, isManualSend = false) {
    if (!active) return;
    cancelRequested = Boolean(shouldCancel);
    manualSendRequested = Boolean(isManualSend);

    if (vadInterval) {
      clearInterval(vadInterval);
      vadInterval = null;
    }
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try {
        mediaRecorder.stop();
        return;
      } catch (_) {}
    }
    resetToIdle();
  }

  function startBrowserFallbackRecognition() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      window.MAX_UI?.addAuditLog('Speech recognition not supported in this browser.', 'danger');
      resetToIdle();
      return;
    }

    const rec = new SpeechRec();
    fallbackSpeechRec = rec;
    rec.lang = currentLang === 'tenglish' ? 'en-IN' : currentLang;
    rec.continuous = true;
    rec.interimResults = true;

    let finalBuffer = '';
    let silenceTimer = null;

    const finalize = () => {
      if (silenceTimer) clearTimeout(silenceTimer);
      try { rec.stop(); } catch (_) {}
    };

    rec.onstart = () => {
      active = true;
      window.MAX_UI?.setState?.('listening');
      setStatusText('LISTENING...');
    };

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) finalBuffer += ` ${piece}`;
        else interim += piece;
      }
      setStatusText(interim ? 'HEARING YOU...' : 'LISTENING...');
      if (silenceTimer) clearTimeout(silenceTimer);
      silenceTimer = setTimeout(finalize, SILENCE_HANGOVER_MS);
    };

    rec.onerror = () => {
      fallbackSpeechRec = null;
      resetToIdle();
    };

    rec.onend = () => {
      if (silenceTimer) clearTimeout(silenceTimer);
      fallbackSpeechRec = null;
      const out = finalBuffer.trim();
      resetToIdle();
      if (out && !cancelRequested) emitTranscript(out, 'voice-web');
    };

    try {
      rec.start();
    } catch (_) {
      fallbackSpeechRec = null;
      resetToIdle();
    }
  }

  async function startWhisperRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      startBrowserFallbackRecognition();
      return;
    }

    cancelRequested = false;
    manualSendRequested = false;
    hasSpoken = false;
    audioChunks = [];

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        },
        video: false
      });
    } catch (err) {
      window.MAX_UI?.addAuditLog(`Mic permission denied: ${err?.message || 'blocked'}`, 'danger');
      resetToIdle();
      return;
    }

    const mimeType = pickMimeType();
    const recorderOpts = mimeType
      ? { mimeType, audioBitsPerSecond: 64000 }
      : { audioBitsPerSecond: 64000 };

    try {
      mediaRecorder = new MediaRecorder(mediaStream, recorderOpts);
    } catch (_) {
      mediaRecorder = new MediaRecorder(mediaStream);
    }

    active = true;
    window.MAX_UI?.setState?.('listening');
    setStatusText('LISTENING...');

    // Vocal-bandpass Web Audio VAD (250Hz - 3400Hz isolates human speech, rejects fan/AC hum)
    const startTime = Date.now();
    let lastSoundTime = startTime;
    let ambientSamples = [];
    let noiseFloor = 0.02;
    let consecutiveVocalFrames = 0;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') await audioCtx.resume();

      const source = audioCtx.createMediaStreamSource(mediaStream);
      const highpass = audioCtx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 250;

      const lowpass = audioCtx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 3400;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.2;

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(analyser);

      const pcmBuf = new Float32Array(analyser.fftSize);

      vadInterval = setInterval(() => {
        if (!active) return;
        const now = Date.now();
        analyser.getFloatTimeDomainData(pcmBuf);

        let sumSq = 0;
        for (let i = 0; i < pcmBuf.length; i += 1) {
          sumSq += pcmBuf[i] * pcmBuf[i];
        }
        const rms = Math.sqrt(sumSq / pcmBuf.length);

        // Phase 1: Calibrate room background noise for 400ms
        if (now - startTime < CALIBRATION_MS) {
          ambientSamples.push(rms);
          const avg = ambientSamples.reduce((a, b) => a + b, 0) / ambientSamples.length;
          noiseFloor = Math.max(0.018, Math.min(0.085, avg * 2.6 + 0.01));
          return;
        }

        // Phase 2: Require sustained human vocal energy (rejects brief desk taps / background noise)
        if (rms > noiseFloor) {
          consecutiveVocalFrames += 1;
          lastSoundTime = now;
          if (!hasSpoken && consecutiveVocalFrames >= REQUIRED_VOCAL_FRAMES) {
            hasSpoken = true;
            setStatusText('HEARING YOU... (tap mic to send)');
          }
        } else {
          consecutiveVocalFrames = 0;
        }

        // Phase 3: End only after full 2.8s silence hangover or 10s with no speech
        if (hasSpoken && now - lastSoundTime > SILENCE_HANGOVER_MS) {
          finishWhisperRecording(false, false);
        } else if (!hasSpoken && now - startTime > NO_SPEECH_TIMEOUT_MS) {
          window.MAX_UI?.addAuditLog('No clear voice detected — tap mic and speak.', 'warn');
          finishWhisperRecording(true, false);
        }
      }, VAD_TICK_MS);
    } catch (_) {
      // If AudioContext fails, let user speak freely until manual tap or maxTimer
      hasSpoken = true;
    }

    maxTimer = setTimeout(() => {
      if (active) finishWhisperRecording(false, true);
    }, MAX_RECORD_MS);

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      const capturedChunks = audioChunks.slice();
      const wasCancelled = cancelRequested;
      const spokeOrManual = hasSpoken || manualSendRequested;
      const usedMime = mediaRecorder?.mimeType || mimeType || 'audio/webm';

      cleanupMedia();

      if (wasCancelled || !spokeOrManual || !capturedChunks.length) {
        resetToIdle();
        return;
      }

      const blob = new Blob(capturedChunks, { type: usedMime });
      const transcript = await transcribeBlob(blob, usedMime);
      resetToIdle();

      if (transcript) {
        emitTranscript(transcript, 'voice-hd');
      } else {
        window.MAX_UI?.addAuditLog('Could not hear words clearly — please speak closer.', 'warn');
      }
    };

    try {
      mediaRecorder.start(250);
    } catch (_) {
      resetToIdle();
      startBrowserFallbackRecognition();
    }
  }

  async function start() {
    if (active) return;

    // Barge-in: stop MAX speaking & pause wake listener before opening mic
    window.MAX_VOICE?.stop?.();
    window.MAX_UI?.pauseWakeForMic?.();

    // Native Capacitor APK custom voice bridge guard (if teammate exposes native STT)
    if (isNativeAPK && typeof window.MaxDeviceBridge?.startVoiceInput === 'function') {
      active = true;
      window.MAX_UI?.setState?.('listening');
      setStatusText('LISTENING (APK)...');
      try {
        const nativeText = await window.MaxDeviceBridge.startVoiceInput(currentLang);
        resetToIdle();
        if (nativeText) emitTranscript(nativeText, 'voice-apk');
        return;
      } catch (_) {
        resetToIdle();
      }
    }

    await startWhisperRecording();
  }

  function stop() {
    if (!active) return;
    if (fallbackSpeechRec) {
      cancelRequested = false;
      try { fallbackSpeechRec.stop(); } catch (_) {}
      return;
    }
    finishWhisperRecording(false, true);
  }

  function cancel() {
    cancelRequested = true;
    if (sttAbortController) {
      try { sttAbortController.abort(); } catch (_) {}
    }
    if (fallbackSpeechRec) {
      try { fallbackSpeechRec.abort(); } catch (_) {}
      fallbackSpeechRec = null;
      resetToIdle();
      return;
    }
    if (active) {
      finishWhisperRecording(true, false);
    } else {
      resetToIdle();
    }
  }

  function toggle() {
    if (active) {
      // Tap mic while speaking = send immediately
      stop();
    } else {
      start();
    }
  }

  window.MAX_VOICE_IN = {
    start,
    stop,
    cancel,
    toggle,
    setLang,
    getLang,
    isActive,
    onCommand,
    isNativeAPK
  };
})();