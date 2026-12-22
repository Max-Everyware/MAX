/* M.A.X. v6.2 — Zero-Lag Instant Voice Input + 3.5s Smart Auto-Send (Survives 2s Mid-Sentence Pause) */

(function () {
  'use strict';

  const FALLBACK_PROXY = 'https://max-ai-proxy.purnasekhar948.workers.dev';
  const AUTO_SEND_SILENCE_MS = 3000; // A 2s mid-sentence pause does not end the utterance.
  const COUNTDOWN_SHOW_MS = 1600;    // Shows countdown only after 1.6s of silence
  const NO_SPEECH_TIMEOUT_MS = 12000;
  const MAX_RECORD_MS = 60000;
  const TOGGLE_DEBOUNCE_MS = 350;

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
  let barAnimTimer = null;
  let hudHideTimer = null;

  let audioChunks = [];
  let hasSpoken = false;
  let peakRms = 0;
  let recordStartTime = 0;
  let lastSpeechActivityTime = 0;
  let manualSendRequested = false;
  let cancelRequested = false;
  let sttAbortController = null;

  // Seamless SpeechRecognition state (survives browser mid-sentence auto-restarts)
  let liveCaptionRec = null;
  let committedText = '';
  let sessionFinal = '';
  let sessionInterim = '';
  let lastCombinedText = '';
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
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  function getCapturedLiveText() {
    return `${committedText} ${sessionFinal} ${sessionInterim}`.replace(/\s+/g, ' ').trim();
  }

  /* ---- Floating Liquid-Glass Voice HUD ---- */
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
          ${Array.from({ length: 12 }, () => '<span class="voice-bar"></span>').join('')}
        </div>
        <div class="voice-hud-transcript" id="voice-hud-transcript">Speak freely — auto-sends when you finish...</div>
      </div>
      <div class="voice-hud-actions">
        <button type="button" id="voice-hud-cancel" class="voice-hud-btn voice-hud-cancel" title="Cancel">✕</button>
      </div>
    `;

    const composerWrap = document.querySelector('.composer-wrap');
    if (composerWrap) composerWrap.prepend(hud);
    else document.body.appendChild(hud);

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

  /* ---- Zero-Lag GPU Transform Waveform (20fps, Zero DOM Layout Reflow) ---- */
  function startWaveformAnimation() {
    const bars = Array.from(document.querySelectorAll('#voice-hud-bars .voice-bar'));
    const timerEl = document.getElementById('voice-hud-timer');
    const freqData = analyserNode ? new Uint8Array(analyserNode.frequencyBinCount) : null;

    stopWaveformAnimation();
    barAnimTimer = setInterval(() => {
      if (!active) return;
      if (timerEl) timerEl.textContent = formatTimer(Date.now() - recordStartTime);

      if (analyserNode && freqData) {
        analyserNode.getByteFrequencyData(freqData);
        const step = Math.max(1, Math.floor(freqData.length / (bars.length * 2)));
        for (let i = 0; i < bars.length; i += 1) {
          const val = freqData[(i + 1) * step] || 0;
          const scaleY = Math.max(0.18, Math.min(1, val / 195));
          bars[i].style.transform = `scaleY(${scaleY.toFixed(2)})`;
        }
      } else {
        const t = Date.now() / 180;
        for (let i = 0; i < bars.length; i += 1) {
          const scaleY = 0.25 + Math.abs(Math.sin(t + i * 0.65)) * 0.65;
          bars[i].style.transform = `scaleY(${scaleY.toFixed(2)})`;
        }
      }
    }, 55);
  }

  function stopWaveformAnimation() {
    if (barAnimTimer) {
      clearInterval(barAnimTimer);
      barAnimTimer = null;
    }
    document.querySelectorAll('#voice-hud-bars .voice-bar').forEach((b) => {
      b.style.transform = 'scaleY(0.2)';
    });
  }

  /* ---- Self-Healing Live SpeechRecognition (Zero-Delay Transcript + Survives Pauses) ---- */
  function startLiveSpeechSession() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec || !active) {
      liveCaptionsBlocked = true;
      return;
    }

    try {
      const rec = new SpeechRec();
      liveCaptionRec = rec;
      rec.lang = currentLang === 'tenglish' ? 'en-IN' : currentLang;
      rec.continuous = true;
      rec.interimResults = true;
      sessionFinal = '';
      sessionInterim = '';

      rec.onresult = (event) => {
        if (!active) return;
        let fin = '';
        let intr = '';
        for (let i = 0; i < event.results.length; i += 1) {
          const piece = String(event.results[i][0]?.transcript || '');
          if (event.results[i].isFinal) fin += ` ${piece}`;
          else intr += ` ${piece}`;
        }
        sessionFinal = fin.trim();
        sessionInterim = intr.trim();

        const combined = getCapturedLiveText();
        if (combined && combined !== lastCombinedText) {
          lastCombinedText = combined;
          hasSpoken = true;
          lastSpeechActivityTime = Date.now();
          updateLiveTranscriptUI(combined, true);
          const st = document.getElementById('voice-hud-status');
          if (st) st.textContent = 'HEARING YOU...';
          setStatusText('HEARING YOU...');
        }
      };

      rec.onerror = (err) => {
        const code = err?.error || '';
        if (code === 'network' || code === 'service-not-allowed' || code === 'not-allowed') {
          liveCaptionsBlocked = true;
        }
        liveCaptionRec = null;
      };

      rec.onend = () => {
        // Save whatever was recognized in this segment before Chrome ended it
        const segment = `${sessionFinal} ${sessionInterim}`.trim();
        if (segment) {
          committedText = `${committedText} ${segment}`.replace(/\s+/g, ' ').trim();
        }
        sessionFinal = '';
        sessionInterim = '';
        liveCaptionRec = null;

        // Keep listening across browser recognition restarts during the silence window.
        if (active && !cancelRequested && !manualSendRequested && !liveCaptionsBlocked) {
          const silentMs = Date.now() - lastSpeechActivityTime;
          if (!hasSpoken || silentMs < AUTO_SEND_SILENCE_MS - 300) {
            setTimeout(() => {
              if (active && !liveCaptionRec && !liveCaptionsBlocked) startLiveSpeechSession();
            }, 120);
          }
        }
      };

      rec.start();
    } catch (_) {
      liveCaptionsBlocked = true;
      liveCaptionRec = null;
    }
  }

  function stopLiveSpeechSession() {
    if (liveCaptionRec) {
      const segment = `${sessionFinal} ${sessionInterim}`.trim();
      if (segment) {
        committedText = `${committedText} ${segment}`.replace(/\s+/g, ' ').trim();
      }
      sessionFinal = '';
      sessionInterim = '';
      try {
        liveCaptionRec.onresult = null;
        liveCaptionRec.onerror = null;
        liveCaptionRec.onend = null;
        liveCaptionRec.stop();
      } catch (_) {}
      liveCaptionRec = null;
    }
  }

  function emitTranscript(text, source = 'voice-fast') {
    const clean = String(text || '').trim();
    if (!clean) return;

    const input = document.getElementById('manual-input');
    if (typeof window.MAX_SEND === 'function') {
      window.MAX_SEND(clean, 'voice');
      return;
    }
    if (typeof commandHandler === 'function') {
      if (input) input.value = '';
      commandHandler(clean, source);
      return;
    }

    if (input) {
      input.value = clean;
      document.getElementById('send-btn')?.click();
    }
  }

  function cleanupMedia() {
    stopWaveformAnimation();
    stopLiveSpeechSession();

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
    for (const mime of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      } catch (_) {}
    }
    return '';
  }

  async function transcribeWhisperFallback(blob, mimeType) {
    if (!blob || blob.size < 450) return '';

    setStatusText('TRANSCRIBING...');
    showHud('CONVERTING VOICE...', 'Processing audio...', 'processing');
    window.MAX_UI?.setState?.('thinking');

    if (sttAbortController) {
      try { sttAbortController.abort(); } catch (_) {}
    }
    sttAbortController = new AbortController();
    const timeoutId = setTimeout(() => sttAbortController?.abort(), 14000);

    try {
      const ext = /mp4/i.test(mimeType) ? 'mp4' : 'webm';
      const url = `${getProxyBase()}/stt?ext=${ext}&lang=${encodeURIComponent(currentLang || 'en-IN')}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': mimeType || 'audio/webm' },
        body: blob,
        signal: sttAbortController.signal
      });
      clearTimeout(timeoutId);
      const data = await res.json().catch(() => ({}));
      return res.ok ? String(data.text || '').trim() : '';
    } catch (_) {
      clearTimeout(timeoutId);
      return '';
    } finally {
      sttAbortController = null;
    }
  }

  function finishRecording(shouldCancel, isManualSend = false) {
    if (!active) return;
    cancelRequested = Boolean(shouldCancel);
    manualSendRequested = Boolean(isManualSend);

    stopLiveSpeechSession();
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

    const instantText = getCapturedLiveText();
    resetToIdle(0);
    if (!cancelRequested && instantText) {
      emitTranscript(instantText, 'voice-fast');
    }
  }

  async function startCapture() {
    cancelRequested = false;
    manualSendRequested = false;
    hasSpoken = false;
    peakRms = 0;
    audioChunks = [];
    committedText = '';
    sessionFinal = '';
    sessionInterim = '';
    lastCombinedText = '';
    liveCaptionsBlocked = false;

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
      const msg = `Mic permission blocked (${err?.name || 'denied'}). Allow microphone in browser.`;
      window.MAX_UI?.addAuditLog(msg, 'danger');
      showHud('MIC BLOCKED', msg, 'error');
      resetToIdle(3000);
      return;
    }

    const mimeType = pickMimeType();
    try {
      mediaRecorder = new MediaRecorder(
        mediaStream,
        mimeType ? { mimeType, audioBitsPerSecond: 48000 } : { audioBitsPerSecond: 48000 }
      );
    } catch (_) {
      mediaRecorder = new MediaRecorder(mediaStream);
    }

    active = true;
    recordStartTime = Date.now();
    lastSpeechActivityTime = recordStartTime;
    window.MAX_UI?.setState?.('listening');
    setStatusText('LISTENING...');
    showHud('LISTENING...', 'Speak freely — auto-sends automatically when you finish...', 'listening');

    // Start instant live SpeechRecognition immediately
    startLiveSpeechSession();

    let ambientSamples = [];
    let noiseFloor = 0.014;
    let consecutiveVocalFrames = 0;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') await audioCtx.resume();

      const source = audioCtx.createMediaStreamSource(mediaStream);
      const hp = audioCtx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 280;

      const lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;

      analyserNode = audioCtx.createAnalyser();
      analyserNode.fftSize = 512;
      analyserNode.smoothingTimeConstant = 0.3;

      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -24;
      compressor.knee.value = 18;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.006;
      compressor.release.value = 0.12;

      source.connect(hp);
      hp.connect(lp);
      lp.connect(compressor);
      compressor.connect(analyserNode);

      const pcmBuf = new Float32Array(analyserNode.fftSize);

      vadInterval = setInterval(() => {
        if (!active) return;
        const now = Date.now();

        if (analyserNode) {
          analyserNode.getFloatTimeDomainData(pcmBuf);
          let sumSq = 0;
          for (let i = 0; i < pcmBuf.length; i += 1) sumSq += pcmBuf[i] * pcmBuf[i];
          const rms = Math.sqrt(sumSq / pcmBuf.length);
          if (rms > peakRms) peakRms = rms;

          if (now - recordStartTime < 450) {
            ambientSamples.push(rms);
            const avg = ambientSamples.reduce((a, b) => a + b, 0) / ambientSamples.length;
            noiseFloor = Math.max(0.012, Math.min(0.06, avg * 2.3 + 0.008));
            return;
          }

          const frequencyData = new Uint8Array(analyserNode.frequencyBinCount);
          analyserNode.getByteFrequencyData(frequencyData);
          const binHz = audioCtx.sampleRate / analyserNode.fftSize;
          let vocalEnergy = 0;
          let rejectEnergy = 0;
          for (let i = 0; i < frequencyData.length; i += 1) {
            const hz = i * binHz;
            if (hz >= 300 && hz <= 2800) vocalEnergy += frequencyData[i] * frequencyData[i];
            else if (hz < 250 || hz > 4000) rejectEnergy += frequencyData[i] * frequencyData[i];
          }
          const dominanceRatio = vocalEnergy / Math.max(1, rejectEnergy);

          // When live captions work (Chrome/Edge), require sustained vocal dominance and strong RMS.
          const rmsThreshold = Math.max(0.022, noiseFloor * 2.8);
          if (rms > rmsThreshold && dominanceRatio > 1.6) {
            consecutiveVocalFrames += 1;
            if (consecutiveVocalFrames >= 3) {
              lastSpeechActivityTime = now;
              if (!hasSpoken && liveCaptionsBlocked) {
                hasSpoken = true;
                setStatusText('HEARING YOU...');
                const st = document.getElementById('voice-hud-status');
                if (st) st.textContent = 'HEARING YOU...';
                updateLiveTranscriptUI('Listening to your voice... auto-sends when you finish.', false);
              }
            }
          } else {
            consecutiveVocalFrames = 0;
          }
        }

        const silentMs = now - lastSpeechActivityTime;

        if (hasSpoken) {
          if (silentMs >= AUTO_SEND_SILENCE_MS) {
            finishRecording(false, false);
            return;
          }
          if (silentMs >= COUNTDOWN_SHOW_MS) {
            const leftSec = Math.max(1, Math.ceil((AUTO_SEND_SILENCE_MS - silentMs) / 1000));
            const st = document.getElementById('voice-hud-status');
            if (st) st.textContent = `WAITING FOR YOU · AUTO-SEND IN ${leftSec}s`;
          }
        } else if (now - recordStartTime > NO_SPEECH_TIMEOUT_MS) {
          showHud('NO VOICE HEARD', 'Tap mic again and speak clearly.', 'error');
          finishRecording(true, false);
        }
      }, 110);
    } catch (_) {}

    startWaveformAnimation();

    maxTimer = setTimeout(() => {
      if (active) finishRecording(false, true);
    }, MAX_RECORD_MS);

    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      const capturedChunks = audioChunks.slice();
      const wasCancelled = cancelRequested;
      const instantLiveText = getCapturedLiveText();
      const usedMime = mediaRecorder?.mimeType || mimeType || 'audio/webm';

      cleanupMedia();

      if (wasCancelled) {
        const input = document.getElementById('manual-input');
        if (input && input.value === instantLiveText) input.value = '';
        resetToIdle(0);
        return;
      }

      // FAST PATH (0ms): Chrome/Edge/APK already gave us live text — respond IMMEDIATELY without Whisper lag!
      if (instantLiveText) {
        showHud('SENDING ✓', instantLiveText, 'listening');
        resetToIdle(350);
        emitTranscript(instantLiveText, 'voice');
        return;
      }

      // FALLBACK PATH (Brave / browsers without Web Speech): transcribe audio blob via Whisper /stt
      if (!capturedChunks.length || (peakRms < 0.004 && !manualSendRequested)) {
        showHud('TOO QUIET', 'Could not hear voice — tap mic and speak closer.', 'error');
        resetToIdle(2000);
        return;
      }

      const blob = new Blob(capturedChunks, { type: usedMime });
      const whisperText = await transcribeWhisperFallback(blob, usedMime);

      if (whisperText) {
        showHud('HEARD YOU ✓', whisperText, 'listening');
        resetToIdle(450);
        emitTranscript(whisperText, 'voice');
      } else {
        showHud('TRY AGAIN', 'Could not understand audio — please speak clearly.', 'error');
        resetToIdle(2400);
      }
    };

    try {
      mediaRecorder.start(300);
    } catch (_) {
      // Even if MediaRecorder fails, keep live SpeechRecognition active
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
      showHud('LISTENING (APK)...', 'Speak freely...', 'listening');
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

    await startCapture();
  }

  function stop() {
    if (!active) return;
    finishRecording(false, true);
  }

  function cancel() {
    cancelRequested = true;
    if (sttAbortController) {
      try { sttAbortController.abort(); } catch (_) {}
    }
    if (active) finishRecording(true, false);
    else resetToIdle(0);
  }

  function toggle() {
    const now = Date.now();
    if (now - lastToggleTs < TOGGLE_DEBOUNCE_MS) return;
    lastToggleTs = now;
    if (active) stop();
    else start();
  }

  function setLang(code) {
    currentLang = String(code || 'en-IN').trim() || 'en-IN';
  }

  function onCommand(cb) {
    if (typeof cb === 'function') commandHandler = cb;
  }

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