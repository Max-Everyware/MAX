/* M.A.X. v6.1 — Live Voice Animation HUD + Real-Time Transcript Display + Low-Gain Mic Fix + Hybrid Whisper/WebSpeech */

(function () {
  'use strict';

  const FALLBACK_PROXY = 'https://max-ai-proxy.purnasekhar948.workers.dev';
  const CALIBRATION_MS = 320;
  const VAD_TICK_MS = 85;
  const REQUIRED_VOCAL_FRAMES = 2;
  const SILENCE_HANGOVER_MS = 2700;
  const NO_SPEECH_TIMEOUT_MS = 12000;
  const MAX_RECORD_MS = 60000;
  const TOGGLE_DEBOUNCE_MS = 380;

  const isNativeAPK = Boolean(window.Capacitor?.isNativePlatform?.());

  let commandHandler = null;
  let active = false;
  let lastToggleTs = 0;
  let currentLang = localStorage.getItem('MAX_LANG_CODE') || 'en-IN';

  let mediaStream = null;
  let mediaRecorder = null;
  let audioCtx = null;
  let analyserNode = null;
  let vadInterval = null;
  let maxTimer = null;
  let animFrameId = null;
  let hudHideTimer = null;

  let audioChunks = [];
  let hasSpoken = false;
  let peakRms = 0;
  let recordStartTime = 0;
  let manualSendRequested = false;
  let cancelRequested = false;
  let sttAbortController = null;

  let liveCaptionRec = null;
  let liveFinalText = '';
  let liveInterimText = '';
  let liveCaptionsBlocked = false;

  function getProxyBase() {
    const base = window.MAX_AI?.getProxyUrl?.() || FALLBACK_PROXY;
    return String(base).replace(/\/+$/, '');
  }

  function setStatusText(text) {
    const el = document.getElementById('orb-label');
    if (el) el.textContent = text;
  }

  function formatTimer(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(sec / 60);
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  /* ---- Floating Liquid-Glass Live Voice HUD (Orb + 14 Waveform Bars + Live Transcript) ---- */
  function ensureVoiceHud() {
    let hud = document.getElementById('max-live-voice-hud');
    if (hud) return hud;

    hud = document.createElement('div');
    hud.id = 'max-live-voice-hud';
    hud.className = 'voice-hud glass-panel hidden';
    hud.innerHTML = `
      <div class="voice-hud-orb" id="voice-hud-orb" aria-hidden="true">
        <span class="voice-hud-ring"></span>
        <span class="voice-hud-core">🎙️</span>
      </div>
      <div class="voice-hud-body">
        <div class="voice-hud-top">
          <span class="voice-hud-status" id="voice-hud-status">LISTENING...</span>
          <span class="voice-hud-timer" id="voice-hud-timer">0:00</span>
        </div>
        <div class="voice-hud-bars" id="voice-hud-bars" aria-hidden="true">
          ${Array.from({ length: 14 }, () => '<span class="voice-bar"></span>').join('')}
        </div>
        <div class="voice-hud-transcript" id="voice-hud-transcript">Speak now — your words will appear here...</div>
      </div>
      <div class="voice-hud-actions">
        <button type="button" id="voice-hud-send" class="voice-hud-btn voice-hud-send" title="Send voice now">✓</button>
        <button type="button" id="voice-hud-cancel" class="voice-hud-btn voice-hud-cancel" title="Cancel">✕</button>
      </div>
    `;

    const composerWrap = document.querySelector('.composer-wrap');
    if (composerWrap) {
      composerWrap.prepend(hud);
    } else {
      document.body.appendChild(hud);
    }

    hud.querySelector('#voice-hud-send')?.addEventListener('click', (e) => {
      e.stopPropagation();
      stop();
    });
    hud.querySelector('#voice-hud-cancel')?.addEventListener('click', (e) => {
      e.stopPropagation();
      cancel();
    });

    return hud;
  }

  function showHud(statusText, transcriptText, mode = 'listening') {
    if (hudHideTimer) {
      clearTimeout(hudHideTimer);
      hudHideTimer = null;
    }
    const hud = ensureVoiceHud();
    hud.classList.remove('hidden', 'hud-error', 'hud-processing');
    if (mode === 'error') hud.classList.add('hud-error');
    if (mode === 'processing') hud.classList.add('hud-processing');

    const st = document.getElementById('voice-hud-status');
    const tr = document.getElementById('voice-hud-transcript');
    if (st && statusText) st.textContent = statusText;
    if (tr && typeof transcriptText === 'string') tr.textContent = transcriptText;
  }

  function hideHud(delayMs = 0) {
    if (hudHideTimer) clearTimeout(hudHideTimer);
    if (delayMs > 0) {
      hudHideTimer = setTimeout(() => {
        document.getElementById('max-live-voice-hud')?.classList.add('hidden');
        hudHideTimer = null;
      }, delayMs);
    } else {
      document.getElementById('max-live-voice-hud')?.classList.add('hidden');
    }
  }

  function updateLiveTranscriptUI(displayText, mirrorToInput = true) {
    const tr = document.getElementById('voice-hud-transcript');
    if (tr) tr.textContent = displayText;
    if (mirrorToInput) {
      const input = document.getElementById('manual-input');
      if (input) input.value = displayText;
    }
  }

  /* ---- 60fps Audio-Reactive Waveform + Pulsing Voice Orb ---- */
  function startWaveformAnimation() {
    const bars = Array.from(document.querySelectorAll('#voice-hud-bars .voice-bar'));
    const orb = document.getElementById('voice-hud-orb');
    const timerEl = document.getElementById('voice-hud-timer');
    const freqData = analyserNode ? new Uint8Array(analyserNode.frequencyBinCount) : null;

    const draw = () => {
      if (!active) return;

      if (timerEl) timerEl.textContent = formatTimer(Date.now() - recordStartTime);

      let avgLevel = 0;
      if (analyserNode && freqData) {
        analyserNode.getByteFrequencyData(freqData);
        const step = Math.max(1, Math.floor(freqData.length / (bars.length * 2)));
        for (let i = 0; i < bars.length; i += 1) {
          const val = freqData[(i + 1) * step] || 0;
          avgLevel += val;
          const pct = Math.max(14, Math.min(100, Math.round((val / 210) * 100)));
          bars[i].style.height = `${pct}%`;
        }
        avgLevel = avgLevel / (bars.length * 255);
      } else {
        const t = Date.now() / 160;
        bars.forEach((b, i) => {
          const pct = Math.round(28 + Math.abs(Math.sin(t + i * 0.6)) * 55);
          b.style.height = `${pct}%`;
        });
        avgLevel = 0.25;
      }

      if (orb) {
        const scale = 1 + Math.min(0.22, avgLevel * 0.45);
        orb.style.transform = `scale(${scale.toFixed(3)})`;
      }

      animFrameId = requestAnimationFrame(draw);
    };

    if (animFrameId) cancelAnimationFrame(animFrameId);
    animFrameId = requestAnimationFrame(draw);
  }

  function stopWaveformAnimation() {
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    const orb = document.getElementById('voice-hud-orb');
    if (orb) orb.style.transform = 'scale(1)';
    document.querySelectorAll('#voice-hud-bars .voice-bar').forEach((b) => {
      b.style.height = '18%';
    });
  }

  /* ---- Parallel Live Captioner (Streams Words On Screen While Recording) ---- */
  function startParallelLiveCaptions() {
    liveFinalText = '';
    liveInterimText = '';
    liveCaptionsBlocked = false;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      liveCaptionsBlocked = true;
      return;
    }

    try {
      const rec = new SpeechRec();
      liveCaptionRec = rec;
      rec.lang = currentLang === 'tenglish' ? 'en-IN' : currentLang;
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        if (!active) return;
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = String(event.results[i][0]?.transcript || '');
          if (event.results[i].isFinal) {
            liveFinalText = `${liveFinalText} ${piece}`.trim();
          } else {
            interim += piece;
          }
        }
        liveInterimText = interim.trim();
        const combined = `${liveFinalText} ${liveInterimText}`.trim();
        if (combined) {
          hasSpoken = true;
          updateLiveTranscriptUI(combined, true);
        }
      };

      rec.onerror = (err) => {
        // Brave disables Web Speech API with 'network' / 'service-not-allowed' — Whisper still works cleanly
        if (err?.error === 'network' || err?.error === 'service-not-allowed') {
          liveCaptionsBlocked = true;
        }
        liveCaptionRec = null;
      };

      rec.onend = () => {
        liveCaptionRec = null;
      };

      rec.start();
    } catch (_) {
      liveCaptionsBlocked = true;
      liveCaptionRec = null;
    }
  }

  function stopParallelLiveCaptions() {
    if (liveCaptionRec) {
      try {
        liveCaptionRec.onresult = null;
        liveCaptionRec.onerror = null;
        liveCaptionRec.onend = null;
        liveCaptionRec.stop();
      } catch (_) {}
      liveCaptionRec = null;
    }
  }

  function getCapturedLiveText() {
    return `${liveFinalText} ${liveInterimText}`.replace(/\s+/g, ' ').trim();
  }

  /* ---- Guaranteed Dispatch to MAX (Works even if app.js didn't bind onCommand) ---- */
  function emitTranscript(text, source = 'voice-hd') {
    const clean = String(text || '').trim();
    if (!clean) return;

    const input = document.getElementById('manual-input');
    if (typeof commandHandler === 'function') {
      if (input) input.value = '';
      commandHandler(clean, source);
      return;
    }

    // Fallback: populate input box and trigger existing Send button
    if (input) {
      input.value = clean;
      const sendBtn = document.getElementById('send-btn');
      if (sendBtn) sendBtn.click();
    }
  }

  function cleanupMedia() {
    stopWaveformAnimation();
    stopParallelLiveCaptions();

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
    analyserNode = null;

    if (mediaStream) {
      try { mediaStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
      mediaStream = null;
    }
    mediaRecorder = null;
  }

  function resetToIdle(hudDelayMs = 0) {
    active = false;
    cleanupMedia();
    hideHud(hudDelayMs);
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
    if (!blob || blob.size < 450) return '';

    setStatusText('TRANSCRIBING...');
    showHud('TRANSCRIBING HD VOICE...', getCapturedLiveText() || 'Converting your speech to text...', 'processing');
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
        window.MAX_UI?.addAuditLog(`HD Voice STT HTTP ${res.status}: ${data.error || 'failed'}`, 'warn');
        return '';
      }
      return String(data.text || '').trim();
    } catch (err) {
      clearTimeout(timeoutId);
      if (err?.name !== 'AbortError') {
        window.MAX_UI?.addAuditLog(`Voice upload error: ${err?.message || 'network'}`, 'warn');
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

    stopParallelLiveCaptions();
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
    resetToIdle(0);
  }

  async function startWhisperRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showHud('MIC UNAVAILABLE', 'Browser microphone recording is not supported here.', 'error');
      resetToIdle(2600);
      return;
    }

    cancelRequested = false;
    manualSendRequested = false;
    hasSpoken = false;
    peakRms = 0;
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
      const msg = `Mic permission blocked (${err?.name || 'denied'}). Allow microphone in browser address bar.`;
      window.MAX_UI?.addAuditLog(msg, 'danger');
      showHud('MIC BLOCKED', msg, 'error');
      resetToIdle(3200);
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
    recordStartTime = Date.now();
    window.MAX_UI?.setState?.('listening');
    setStatusText('LISTENING...');
    showHud('LISTENING...', 'Speak now — watching your voice live...', 'listening');

    // Start parallel browser live captions (streams real-time words on Chrome/Edge/APK)
    startParallelLiveCaptions();

    let lastSoundTime = recordStartTime;
    let ambientSamples = [];
    let noiseFloor = 0.008;
    let consecutiveVocalFrames = 0;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') await audioCtx.resume();

      const source = audioCtx.createMediaStreamSource(mediaStream);
      const highpass = audioCtx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 220;

      const lowpass = audioCtx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 3600;

      analyserNode = audioCtx.createAnalyser();
      analyserNode.fftSize = 1024;
      analyserNode.smoothingTimeConstant = 0.25;

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(analyserNode);

      const pcmBuf = new Float32Array(analyserNode.fftSize);

      vadInterval = setInterval(() => {
        if (!active || !analyserNode) return;
        const now = Date.now();
        analyserNode.getFloatTimeDomainData(pcmBuf);

        let sumSq = 0;
        for (let i = 0; i < pcmBuf.length; i += 1) {
          sumSq += pcmBuf[i] * pcmBuf[i];
        }
        const rms = Math.sqrt(sumSq / pcmBuf.length);
        if (rms > peakRms) peakRms = rms;

        // Phase 1: Quick room ambient calibration (320ms)
        if (now - recordStartTime < CALIBRATION_MS) {
          ambientSamples.push(rms);
          const avg = ambientSamples.reduce((a, b) => a + b, 0) / ambientSamples.length;
          noiseFloor = Math.max(0.005, Math.min(0.045, avg * 1.9 + 0.004));
          return;
        }

        // Phase 2: Sensitive human-band vocal detection
        if (rms > noiseFloor) {
          consecutiveVocalFrames += 1;
          lastSoundTime = now;
          if (!hasSpoken && consecutiveVocalFrames >= REQUIRED_VOCAL_FRAMES) {
            hasSpoken = true;
            setStatusText('HEARING YOU...');
            const st = document.getElementById('voice-hud-status');
            if (st) st.textContent = 'HEARING YOU · TAP ✓ TO SEND';
            if (!getCapturedLiveText() && liveCaptionsBlocked) {
              updateLiveTranscriptUI('Voice detected — capturing HD audio (live preview blocked by Brave, tap ✓ or pause to send)...', false);
            }
          }
        } else {
          consecutiveVocalFrames = 0;
        }

        // Phase 3: 2.7s silence hangover or 12s no-speech timeout
        if (hasSpoken && now - lastSoundTime > SILENCE_HANGOVER_MS) {
          finishWhisperRecording(false, false);
        } else if (!hasSpoken && now - recordStartTime > NO_SPEECH_TIMEOUT_MS) {
          showHud('NO VOICE HEARD', 'Check your laptop mic volume or speak closer, then tap mic again.', 'error');
          window.MAX_UI?.addAuditLog('No voice detected in 12s — check active microphone.', 'warn');
          finishWhisperRecording(true, false);
        }
      }, VAD_TICK_MS);
    } catch (_) {
      hasSpoken = true;
    }

    startWaveformAnimation();

    maxTimer = setTimeout(() => {
      if (active) finishWhisperRecording(false, true);
    }, MAX_RECORD_MS);

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      const capturedChunks = audioChunks.slice();
      const wasCancelled = cancelRequested;
      const liveTextFallback = getCapturedLiveText();
      const elapsedMs = Date.now() - recordStartTime;
      const usedMime = mediaRecorder?.mimeType || mimeType || 'audio/webm';
      const hadAnyVoice = hasSpoken || manualSendRequested || peakRms > 0.003 || Boolean(liveTextFallback) || elapsedMs > 1200;

      cleanupMedia();

      if (wasCancelled) {
        const input = document.getElementById('manual-input');
        if (input && input.value === liveTextFallback) input.value = '';
        resetToIdle(peakRms === 0 ? 2200 : 0);
        return;
      }

      if (!hadAnyVoice || !capturedChunks.length) {
        showHud('TOO QUIET', 'Could not hear your voice — tap mic and speak closer.', 'error');
        resetToIdle(2400);
        return;
      }

      const blob = new Blob(capturedChunks, { type: usedMime });
      const whisperText = await transcribeBlob(blob, usedMime);
      const finalTranscript = whisperText || liveTextFallback;

      if (finalTranscript) {
        showHud('HEARD YOU ✓', finalTranscript, 'listening');
        updateLiveTranscriptUI(finalTranscript, true);
        resetToIdle(700);
        emitTranscript(finalTranscript, whisperText ? 'voice-hd' : 'voice-live');
      } else {
        const errMsg = 'Could not transcribe audio (check internet or disable Brave Shields for this site).';
        window.MAX_UI?.addAuditLog(errMsg, 'warn');
        showHud('TRANSCRIPTION FAILED', errMsg, 'error');
        resetToIdle(3200);
      }
    };

    try {
      mediaRecorder.start(250);
    } catch (err) {
      showHud('MIC ERROR', `Could not start recorder: ${err?.message || 'unknown'}`, 'error');
      resetToIdle(2600);
    }
  }

  async function start() {
    if (active) return;
    window.MAX_VOICE?.stop?.();
    window.MAX_UI?.pauseWakeForMic?.();

    if (isNativeAPK && typeof window.MaxDeviceBridge?.startVoiceInput === 'function') {
      active = true;
      recordStartTime = Date.now();
      window.MAX_UI?.setState?.('listening');
      setStatusText('LISTENING (APK)...');
      showHud('LISTENING (APK)...', 'Speak now...', 'listening');
      startWaveformAnimation();
      try {
        const nativeText = await window.MaxDeviceBridge.startVoiceInput(currentLang);
        resetToIdle(0);
        if (nativeText) emitTranscript(nativeText, 'voice-apk');
        return;
      } catch (_) {
        resetToIdle(0);
      }
    }

    await startWhisperRecording();
  }

  function stop() {
    if (!active) return;
    finishWhisperRecording(false, true);
  }

  function cancel() {
    cancelRequested = true;
    if (sttAbortController) {
      try { sttAbortController.abort(); } catch (_) {}
    }
    if (active) {
      finishWhisperRecording(true, false);
    } else {
      resetToIdle(0);
    }
  }

  function toggle() {
    const now = Date.now();
    if (now - lastToggleTs < TOGGLE_DEBOUNCE_MS) return;
    lastToggleTs = now;

    if (active) {
      stop();
    } else {
      start();
    }
  }

  function setLang(code) {
    currentLang = String(code || 'en-IN').trim() || 'en-IN';
  }

  function onCommand(cb) {
    if (typeof cb === 'function') commandHandler = cb;
  }

  // Self-wire Mic & Stop buttons safely (debounce prevents double-toggle with app.js)
  document.addEventListener('DOMContentLoaded', () => {
    ensureVoiceHud();
    document.getElementById('mic-btn')?.addEventListener('click', () => toggle());
    document.getElementById('stop-btn')?.addEventListener('click', () => {
      if (active) cancel();
      window.MAX_VOICE?.stop?.();
    });
  });

  window.MAX_VOICE_IN = {
    start,
    stop,
    cancel,
    toggle,
    startListening: start,
    stopListening: stop,
    toggleListening: toggle,
    setLang,
    setLanguage: setLang,
    getLang: () => currentLang,
    isActive: () => active,
    isListening: () => active,
    onCommand,
    onResult: onCommand,
    init: onCommand,
    isNativeAPK
  };
})();