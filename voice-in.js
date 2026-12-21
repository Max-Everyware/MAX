/* M.A.X. v3.0 — Instant Native Voice Input + Whisper Fallback + Anti-Stuck Lock */

(function () {
  'use strict';

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  let currentLang = 'en-IN';
  let commandCallback = null;
  let active = false;
  let starting = false;
  let startToken = 0;

  let recognition = null;
  let mediaStream = null;
  let mediaRecorder = null;
  let audioChunks = [];
  let maxTimer = null;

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
    return Boolean(SpeechRec || (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder));
  }

  function dispatch(text) {
    const clean = String(text || '').trim();
    if (!clean || HALLUCINATION_RE.test(clean) || typeof commandCallback !== 'function') return;
    const stripped = clean.replace(/^\b(?:hey\s+)?max\b[,\s]*/i, '').trim() || clean;
    window.MAX_VOICE_HUD?.set?.('thinking');
    commandCallback(stripped, 'voice');
  }

  function cleanupAudioHardware() {
    if (maxTimer) {
      clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (mediaStream) {
      try { mediaStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
      mediaStream = null;
    }
    mediaRecorder = null;
    audioChunks = [];
  }

  function resetUI() {
    active = false;
    starting = false;
    setOrbText('READY');
    if (!window.MAX_VOICE?.isSpeaking?.()) {
      window.MAX_VOICE_HUD?.set?.('idle');
      window.MAX_UI?.setState?.(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
    }
  }

  function startNativeRecognition() {
    if (!SpeechRec) return false;
    const myToken = ++startToken;
    starting = true;

    try {
      if (recognition) {
        try { recognition.abort(); } catch (_) {}
        recognition = null;
      }

      const rec = new SpeechRec();
      recognition = rec;
      rec.lang = currentLang || 'en-IN';
      rec.interimResults = false;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        if (myToken !== startToken) return;
        starting = false;
        active = true;
        setOrbText('LISTENING');
        window.MAX_VOICE_HUD?.set?.('listening');
        window.MAX_UI?.setState?.('listening');
      };

      rec.onresult = (event) => {
        if (myToken !== startToken) return;
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        active = false;
        starting = false;
        if (transcript.trim()) {
          dispatch(transcript);
        } else {
          resetUI();
        }
      };

      rec.onerror = () => {
        if (myToken !== startToken) return;
        recognition = null;
        resetUI();
      };

      rec.onend = () => {
        if (myToken !== startToken) return;
        recognition = null;
        if (active || starting) resetUI();
      };

      // Safety auto-reset if WebView mic hangs for >10s
      maxTimer = setTimeout(() => {
        if (myToken === startToken && (active || starting)) {
          stop();
        }
      }, 10000);

      rec.start();
      return true;
    } catch (_) {
      recognition = null;
      resetUI();
      return false;
    }
  }

  async function startWhisperRecording() {
    const myToken = ++startToken;
    starting = true;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (myToken !== startToken) {
        cleanupAudioHardware();
        return;
      }
      audioChunks = [];
      mediaRecorder = new MediaRecorder(mediaStream);
      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunks.push(e.data);
      };
      mediaRecorder.onstop = async () => {
        const blob = new Blob(audioChunks, { type: 'audio/webm' });
        cleanupAudioHardware();
        if (!blob.size || myToken !== startToken) {
          resetUI();
          return;
        }
        window.MAX_VOICE_HUD?.set?.('thinking');
        try {
          const proxyBase = window.MAX_AI?.getProxyUrl?.() || '';
          const form = new FormData();
          form.append('file', blob, 'audio.webm');
          form.append('language', (currentLang || 'en').split('-')[0]);
          const res = await fetch(`${proxyBase.replace(/\/$/, '')}/whisper`, {
            method: 'POST',
            body: form
          });
          const data = await res.json();
          if (data?.text) dispatch(data.text);
          else resetUI();
        } catch (_) {
          resetUI();
        }
      };

      active = true;
      starting = false;
      setOrbText('LISTENING');
      window.MAX_VOICE_HUD?.set?.('listening');
      window.MAX_UI?.setState?.('listening');
      mediaRecorder.start();

      maxTimer = setTimeout(() => {
        if (mediaRecorder && mediaRecorder.state === 'recording') {
          try { mediaRecorder.stop(); } catch (_) {}
        }
      }, 6500);
    } catch (_) {
      cleanupAudioHardware();
      resetUI();
    }
  }

  function start() {
    // If already listening, stop cleanly (toggle behavior)
    if (active || starting) {
      stop();
      return false;
    }

    // Stop any current TTS so mic doesn't hear MAX speaking
    window.MAX_VOICE?.stop?.();

    // 1. Instant Native Speech Recognition FIRST
    if (SpeechRec) {
      return startNativeRecognition();
    }

    // 2. Whisper Cloud fallback if native SpeechRec is unavailable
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
    return false;
  }

  function stop() {
    startToken += 1;
    starting = false;
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      try { mediaRecorder.stop(); } catch (_) {}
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