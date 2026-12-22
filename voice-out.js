/* M.A.X. v6.0 — Low-Latency Pipelined HD Voice Output (TTS-Only Markdown Strip + Lookahead Prefetch) */

(function () {
  'use strict';

  const FALLBACK_PROXY = 'https://max-ai-proxy.purnasekhar948.workers.dev';
  const MIN_CHUNK_CHARS = 140;
  const MAX_CHUNK_CHARS = 220;

  let speaking = false;
  let playToken = 0;
  let currentLang = localStorage.getItem('MAX_LANG_CODE') || 'en-IN';
  let activeAudio = null;
  let activeAbort = null;
  let activeBlobUrls = [];
  let sharedAudioContext = null;

  function prewarmAudio() {
    try {
      if (!sharedAudioContext) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) sharedAudioContext = new Ctx();
      }
      if (sharedAudioContext?.state === 'suspended') sharedAudioContext.resume().catch(() => {});
      if (sharedAudioContext) {
        const osc = sharedAudioContext.createOscillator();
        const gain = sharedAudioContext.createGain();
        gain.gain.value = 0.0001;
        osc.connect(gain);
        gain.connect(sharedAudioContext.destination);
        osc.start();
        osc.stop(sharedAudioContext.currentTime + 0.01);
      }
    } catch (_) {}
  }
  document.addEventListener('pointerdown', prewarmAudio, { passive: true, once: true });
  document.addEventListener('keydown', prewarmAudio, { once: true });

  function getProxyBase() {
    const base = window.MAX_AI?.getProxyUrl?.() || FALLBACK_PROXY;
    return String(base).replace(/\/+$/, '');
  }

  function setLang(code) {
    currentLang = String(code || 'en-IN').trim() || 'en-IN';
  }

  function getLang() {
    return currentLang;
  }

  function isSpeaking() {
    return speaking;
  }

  function mapToTtsCode(rawCode, sampleText) {
    // Auto-detect native script in text for accurate pronunciation
    if (/[\u0C00-\u0C7F]/.test(sampleText)) return 'te';
    if (/[\u0900-\u097F]/.test(sampleText)) return 'hi';
    if (/[\u0B80-\u0BFF]/.test(sampleText)) return 'ta';
    if (/[\u0C80-\u0CFF]/.test(sampleText)) return 'kn';
    if (/[\u0D00-\u0D7F]/.test(sampleText)) return 'ml';
    if (/[\u0980-\u09FF]/.test(sampleText)) return 'bn';
    if (/[\u0600-\u06FF]/.test(sampleText)) return 'ar';
    if (/[\u3040-\u30FF]/.test(sampleText)) return 'ja';
    if (/[\uAC00-\uD7AF]/.test(sampleText)) return 'ko';

    const low = String(rawCode || 'en-IN').toLowerCase();
    if (low === 'tenglish') return 'en';
    if (low === 'zh-cn' || low === 'zh') return 'zh-CN';
    const iso = low.split('-')[0];
    return /^[a-z]{2}$/.test(iso) ? iso : 'en';
  }

  /* Strip Markdown strictly for TTS audio — never alters displayed UI text */
  function cleanForSpeech(rawText) {
    return String(rawText || '')
      .replace(/```[\s\S]*?```/g, ' Code example is shown on screen. ')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
      .replace(/https?:\/\/\S+/g, ' link ')
      .replace(/^\s{0,3}#{1,6}\s+/gm, '')
      .replace(/^\s*[-*•]\s+/gm, '')
      .replace(/^\s*\d+\.\s+/gm, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/[_~>|]/g, ' ')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
      .replace(/\n+/g, '. ')
      .replace(/\s+/g, ' ')
      .replace(/\.{2,}/g, '.')
      .trim();
  }

  function splitIntoChunks(text) {
    if (!text) return [];
    const sentences = text.match(/[^.!?,;\n]+(?:[.!?,;]|$)/g) || [text];
    const chunks = [];
    let buf = '';

    for (const rawS of sentences) {
      const s = rawS.trim();
      if (!s) continue;
      if ((buf ? `${buf} ${s}` : s).length <= MAX_CHUNK_CHARS) {
        buf = buf ? `${buf} ${s}` : s;
      } else {
        if (buf) chunks.push(buf);
        if (s.length <= MAX_CHUNK_CHARS) {
          buf = s;
        } else {
          // Split overly long sentence by words
          const words = s.split(/\s+/);
          let part = '';
          for (const w of words) {
            if ((part ? `${part} ${w}` : w).length <= MAX_CHUNK_CHARS) {
              part = part ? `${part} ${w}` : w;
            } else {
              if (part) chunks.push(part);
              part = w;
            }
          }
          buf = part;
        }
      }
    }
    if (buf) chunks.push(buf);
    return chunks;
  }

  function revokeBlobs() {
    for (const u of activeBlobUrls) {
      try { URL.revokeObjectURL(u); } catch (_) {}
    }
    activeBlobUrls = [];
  }

  async function fetchChunkBlobUrl(chunkText, tl, signal) {
    const url = `${getProxyBase()}/tts?tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(chunkText)}`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
    const blob = await res.blob();
    if (!blob || blob.size < 200) throw new Error('Empty TTS audio');
    const objUrl = URL.createObjectURL(blob);
    activeBlobUrls.push(objUrl);
    return objUrl;
  }

  function playBlobUrl(objUrl, token) {
    return new Promise((resolve, reject) => {
      if (token !== playToken) {
        resolve();
        return;
      }
      const audio = new Audio(objUrl);
      activeAudio = audio;
      audio.preload = 'auto';

      audio.onended = () => {
        if (activeAudio === audio) activeAudio = null;
        resolve();
      };
      audio.onerror = () => {
        if (activeAudio === audio) activeAudio = null;
        reject(new Error('Audio element error'));
      };

      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch((err) => {
          if (activeAudio === audio) activeAudio = null;
          reject(err);
        });
      }
    });
  }

  function speakBrowserFallback(text, langCode, token) {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window) || token !== playToken) {
        resolve();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = langCode === 'tenglish' ? 'en-IN' : langCode;
        utter.rate = 1.04;
        utter.pitch = 1.0;
        utter.onend = resolve;
        utter.onerror = resolve;
        window.speechSynthesis.speak(utter);
      } catch (_) {
        resolve();
      }
    });
  }

  function stop() {
    playToken += 1;
    speaking = false;

    if (activeAbort) {
      try { activeAbort.abort(); } catch (_) {}
      activeAbort = null;
    }
    if (activeAudio) {
      try {
        activeAudio.pause();
        activeAudio.src = '';
      } catch (_) {}
      activeAudio = null;
    }
    revokeBlobs();

    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }

    if (!window.MAX_VOICE_IN?.isActive?.()) {
      window.MAX_UI?.setState?.(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
    }
  }

  async function speak(rawText, langOverride) {
    const clean = cleanForSpeech(rawText);
    if (!clean) return;

    stop();
    const myToken = playToken;
    speaking = true;

    const targetLang = langOverride || window.MAX_AI?.getLanguage?.()?.code || currentLang || 'en-IN';
    const tl = mapToTtsCode(targetLang, clean);
    const chunks = splitIntoChunks(clean);

    window.MAX_UI?.setState?.('speaking');
    activeAbort = new AbortController();
    const signal = activeAbort.signal;

    try {
      // Pipelined lookahead queue: prefetch i+1 and i+2 while chunk i plays
      let nextPromise = chunks.length ? fetchChunkBlobUrl(chunks[0], tl, signal) : null;
      let secondNextPromise = chunks.length > 1 ? fetchChunkBlobUrl(chunks[1], tl, signal).catch(() => null) : null;

      for (let i = 0; i < chunks.length; i += 1) {
        if (myToken !== playToken) break;

        const currentUrl = await nextPromise;
        if (myToken !== playToken) break;

        nextPromise = secondNextPromise;
        secondNextPromise = i + 2 < chunks.length
          ? fetchChunkBlobUrl(chunks[i + 2], tl, signal).catch(() => null)
          : null;

        if (currentUrl) {
          await playBlobUrl(currentUrl, myToken);
        } else {
          await speakBrowserFallback(chunks[i], targetLang, myToken);
        }
      }

      if (myToken === playToken) {
        window.MAX_UI?.addAuditLog(`Voice OK: Pipelined HD TTS (${tl})`, 'safe');
      }
    } catch (err) {
      if (myToken === playToken && err?.name !== 'AbortError') {
        await speakBrowserFallback(clean, targetLang, myToken);
      }
    } finally {
      if (myToken === playToken) {
        speaking = false;
        activeAbort = null;
        revokeBlobs();
        if (!window.MAX_VOICE_IN?.isActive?.()) {
          window.MAX_UI?.setState?.(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
        }
      }
    }
  }

  window.MAX_VOICE = {
    speak,
    stop,
    setLang,
    getLang,
    isSpeaking,
    cleanForSpeech
  };
})();