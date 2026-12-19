/* M.A.X. v2.1 — Reliable Multilingual Voice Input (Desktop + Android Chrome Optimized) */

(function () {
  'use strict';

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  let recognition = null;
  let active = false;
  let currentLang = 'en-IN';
  let commandCallback = null;
  let finalTranscript = '';
  let lastInterim = '';
  let dispatched = false;
  let prevOrbLabel = 'SYSTEM READY';

  try {
    currentLang = localStorage.getItem('MAX_LANG_CODE') || 'en-IN';
  } catch (_) {}

  function isSupported() {
    return Boolean(SpeechRec);
  }

  async function isBraveBrowser() {
    try {
      return Boolean(navigator.brave && (await navigator.brave.isBrave()));
    } catch (_) {
      return false;
    }
  }

  function setOrbText(text) {
    const el = document.getElementById('orb-label');
    if (el) el.textContent = text;
  }

  function setLang(langCode) {
    if (langCode && typeof langCode === 'string') {
      currentLang = langCode.trim();
    }
  }

  function getLang() {
    return currentLang;
  }

  function dispatch(text) {
    const clean = String(text || '').trim();
    if (!clean || dispatched || typeof commandCallback !== 'function') return;
    dispatched = true;
    const stripped = clean.replace(/^\b(?:hey\s+)?max\b[,\s]*/i, '').trim() || clean;
    commandCallback(stripped, 'voice');
  }

  function finishSession() {
    active = false;
    recognition = null;
    if (!window.MAX_VOICE?.isSpeaking?.()) {
      window.MAX_UI?.setState(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
      setOrbText(prevOrbLabel || 'SYSTEM READY');
    }
  }

  function start() {
    if (!isSupported()) {
      window.MAX_UI?.addMessage(
        'alert',
        'Voice input ee browser lo support ledhu bro. Google Chrome or Microsoft Edge lo open cheyandi.'
      );
      return false;
    }

    // Stop any ongoing speech first so mic never fights speaker output
    window.MAX_VOICE?.stop?.();

    if (active && recognition) {
      stop();
      return false;
    }

    const orbEl = document.getElementById('orb-label');
    if (orbEl && orbEl.textContent && !orbEl.textContent.startsWith('LISTENING')) {
      prevOrbLabel = orbEl.textContent;
    }

    finalTranscript = '';
    lastInterim = '';
    dispatched = false;

    const rec = new SpeechRec();
    rec.lang = currentLang || 'en-IN';
    rec.continuous = false; // Crisp single-turn capture (prevents Android Chrome & loop crashes)
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    recognition = rec;
    active = true;

    rec.onstart = () => {
      window.MAX_UI?.setState('listening');
      setOrbText(`LISTENING (${rec.lang})...`);
    };

    rec.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const part = res[0]?.transcript || '';
        if (res.isFinal) {
          finalTranscript += `${part} `;
        } else {
          interim += part;
        }
      }
      if (interim.trim()) {
        lastInterim = interim.trim();
        setOrbText(`"${lastInterim.slice(0, 34)}${lastInterim.length > 34 ? '...' : ''}"`);
      } else if (finalTranscript.trim()) {
        setOrbText(`"${finalTranscript.trim().slice(0, 34)}"`);
      }
    };

    rec.onerror = async (event) => {
      const err = event?.error || 'unknown';
      if (err === 'aborted') return;

      if (err === 'not-allowed' || err === 'service-not-allowed') {
        window.MAX_UI?.addMessage(
          'alert',
          'Mic permission blocked! Address bar lo Lock/Site Settings icon click chesi Microphone -> Allow chesi page refresh cheyandi.'
        );
        window.MAX_UI?.addAuditLog(`Mic error: ${err}`, 'danger');
      } else if (err === 'audio-capture') {
        window.MAX_UI?.addMessage(
          'alert',
          'Microphone detect avaledhu bro. Laptop/Phone mic connect ayindho ledo check cheyandi.'
        );
        window.MAX_UI?.addAuditLog('Mic error: audio-capture (no mic found)', 'danger');
      } else if (err === 'network') {
        const brave = await isBraveBrowser();
        window.MAX_UI?.addMessage(
          'alert',
          brave
            ? 'Brave browser Web Speech voice servers ni block chesthundhi bro! Ee link ni Google Chrome or Edge lo open cheyandi — voice instant ga pani chesthundhi.'
            : 'Voice recognition network error vachindhi. Google Chrome lo stable internet tho malli Talk tap cheyandi.'
        );
        window.MAX_UI?.addAuditLog(`Mic network error${brave ? ' (Brave blocked)' : ''}`, 'danger');
      } else if (err === 'no-speech') {
        window.MAX_UI?.addAuditLog('Mic heard no speech — tap Talk and speak closer.', 'warn');
      } else {
        window.MAX_UI?.addAuditLog(`Mic error: ${err}`, 'warn');
      }
      finishSession();
    };

    rec.onend = () => {
      const captured = (finalTranscript || lastInterim).trim();
      finishSession();
      if (captured) {
        dispatch(captured);
      }
    };

    try {
      rec.start();
      return true;
    } catch (e) {
      window.MAX_UI?.addAuditLog(`Mic start error: ${e?.message || 'busy'}`, 'warn');
      finishSession();
      return false;
    }
  }

  function stop() {
    active = false;
    if (recognition) {
      try {
        recognition.abort();
      } catch (_) {
        try { recognition.stop(); } catch (__) {}
      }
      recognition = null;
    }
    finishSession();
  }

  function toggle() {
    if (active) {
      stop();
      return false;
    }
    return start();
  }

  window.MAX_VOICE_IN = {
    start,
    stop,
    toggle,
    setLang,
    getLang,
    isActive: () => active,
    isSupported,
    onCommand(cb) {
      commandCallback = cb;
    }
  };
})();