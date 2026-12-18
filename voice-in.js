/* M.A.X. v2.0 — Continuous Voice Recognition, Wake Word & Barge-in (window.MAX_VOICE_IN) */

(function () {
  'use strict';

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  let recognition = null;
  let active = false;
  let directCaptureUntil = 0;
  let restartTimer = null;
  let backoffMs = 300;
  let commandCallback = null;

  function isSupported() {
    return Boolean(SpeechRec);
  }

  function dispatch(text) {
    const clean = String(text || '').trim();
    if (!clean || typeof commandCallback !== 'function') return;
    commandCallback(clean, 'voice');
  }

  function initRecognizer() {
    if (!SpeechRec || recognition) return recognition;

    recognition = new SpeechRec();
    recognition.lang = 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      backoffMs = 300;
      if (active) {
        window.MAX_UI?.setState('listening');
      }
    };

    recognition.onresult = (event) => {
      let interim = '';
      let finalText = '';

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const part = res[0]?.transcript || '';
        if (res.isFinal) finalText += `${part} `;
        else interim += part;
      }

      const combined = `${finalText} ${interim}`.trim().toLowerCase();

      // Always allow ambient barge-in interrupt even while speaking
      if (window.MAX_VOICE?.isSpeaking?.()) {
        if (combined.includes('max stop') || combined.includes('stop max')) {
          window.MAX_VOICE.stop();
          directCaptureUntil = Date.now() + 5000;
          window.MAX_UI?.setState('listening');
        }
        return;
      }

      const finalized = finalText.trim();
      if (!finalized) return;

      // Offline dictation bypasses wake-word requirement
      if (window.MAX_DOCS?.isDictating?.()) {
        dispatch(finalized);
        return;
      }

      // Direct push-to-talk window right after tapping Talk button
      if (Date.now() < directCaptureUntil) {
        directCaptureUntil = 0;
        const stripped = finalized.replace(/^\b(?:hey\s+)?max\b[,\s]*/i, '').trim();
        if (stripped) dispatch(stripped);
        return;
      }

      // Wake-word matching ("MAX ..." or "Hey MAX ...")
      const wakeWord = (window.MAX_CONFIG?.wakeWord || 'max').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const wakeRegex = new RegExp(`\\b(?:hey\\s+)?${wakeWord}\\b[,\\s]*(.*)`, 'i');
      const match = finalized.match(wakeRegex);

      if (match) {
        const afterWake = (match[1] || '').trim();
        if (afterWake) {
          dispatch(afterWake);
        } else {
          directCaptureUntil = Date.now() + 8000;
          window.MAX_UI?.addMessage('max', 'Yes bro, listening...');
          window.MAX_VOICE?.speak('Yes bro?');
        }
      }
    };

    recognition.onerror = (event) => {
      const err = event?.error || '';
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        active = false;
        window.MAX_UI?.addMessage(
          'alert',
          'Microphone permission denied or blocked. Use HTTPS (GitHub Pages / localhost) inside Chrome.'
        );
        window.MAX_UI?.addAuditLog(`Mic permission error: ${err}`, 'danger');
        window.MAX_UI?.setState(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
      } else if (err === 'network') {
        window.MAX_UI?.addAuditLog('Speech service network error — retrying or use typed bar.', 'warn');
        backoffMs = Math.min(3500, backoffMs + 600);
      }
    };

    recognition.onend = () => {
      if (!active) {
        if (!window.MAX_VOICE?.isSpeaking?.()) {
          window.MAX_UI?.setState(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
        }
        return;
      }
      clearTimeout(restartTimer);
      restartTimer = setTimeout(() => {
        if (!active) return;
        try {
          recognition.start();
        } catch (_) {}
      }, backoffMs);
    };

    return recognition;
  }

  function start(fromTap) {
    if (!isSupported()) {
      window.MAX_UI?.addMessage(
        'alert',
        'Web Speech API unavailable in this browser (Brave often blocks it). Open in Chrome over HTTPS or type below.'
      );
      return false;
    }

    initRecognizer();
    active = true;
    if (fromTap) directCaptureUntil = Date.now() + 12000;

    try {
      recognition.start();
    } catch (_) {
      // Already running — safe to ignore
    }
    window.MAX_UI?.setState('listening');
    return true;
  }

  function stop() {
    active = false;
    directCaptureUntil = 0;
    clearTimeout(restartTimer);
    if (recognition) {
      try {
        recognition.stop();
      } catch (_) {}
    }
    if (!window.MAX_VOICE?.isSpeaking?.()) {
      window.MAX_UI?.setState(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
    }
  }

  function toggle() {
    if (active) {
      stop();
      return false;
    }
    return start(true);
  }

  window.MAX_VOICE_IN = {
    start,
    stop,
    toggle,
    isActive: () => active,
    isSupported,
    onCommand(cb) {
      commandCallback = cb;
    }
  };
})();