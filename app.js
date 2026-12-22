/* M.A.X. v3.0 — Offline-First Router + Dual Modes + Cloudflare KV Auto-Database Sync (APK-Ready) */

(function () {
  'use strict';

  const MOOD_STORAGE = 'MAX_ACTIVE_MOOD';
  const PROGRESS_LOCAL_KEY = 'MAX_PROGRESS_SNAPSHOT_V1';
  const SYNC_USER_KEY = 'MAX_SYNC_USER_ID';

  function ensureNoReferrerMeta() {
    try {
      let meta = document.querySelector('meta[name="referrer"]');
      if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'referrer';
        document.head.appendChild(meta);
      }
      meta.content = 'no-referrer';
    } catch (_) {}
  }
  ensureNoReferrerMeta();

  const WORLD_LANGUAGES = [
    { name: 'English', label: '🌐 English', code: 'en-IN', tts: 'en', aliases: ['english', 'eng', 'en', 'ఇంగ్లీష్', 'ఇంగ్లిష్', 'इंग्लिश', 'अंग्रेजी'], greeting: 'Switched to English. How can I help you?' },
    { name: 'Telugu', label: '🌐 తెలుగు (Telugu)', code: 'te-IN', tts: 'te', aliases: ['telugu', 'తెలుగు', 'तेलुगु'], greeting: 'తెలుగు భాషలోకి మార్చాను. మీకు ఎలా సహాయం చేయగలను?' },
    { name: 'Tenglish', label: '🌐 Tenglish', code: 'en-IN', tts: 'en', aliases: ['tenglish', 'telugu english', 'తెంగ్లీష్'], greeting: 'Tenglish mode on chesa! Cheppu em kavali?' },
    { name: 'Hindi', label: '🌐 हिन्दी (Hindi)', code: 'hi-IN', tts: 'hi', aliases: ['hindi', 'हिन्दी', 'हिंदी', 'హిందీ'], greeting: 'मैंने भाषा हिंदी में बदल दी है। मैं आपकी क्या मदद कर सकता हूँ?' },
    { name: 'Tamil', label: '🌐 தமிழ் (Tamil)', code: 'ta-IN', tts: 'ta', aliases: ['tamil', 'தமிழ்', 'తమిళం', 'तमिल'], greeting: 'தமிழ் மொழிக்கு மாற்றப்பட்டது. உங்களுக்கு எப்படி உதவலாம்?' },
    { name: 'Kannada', label: '🌐 ಕನ್ನಡ (Kannada)', code: 'kn-IN', tts: 'kn', aliases: ['kannada', 'ಕನ್ನಡ', 'కన్నడ', 'कन्नड़'], greeting: 'ಕನ್ನಡ ಭಾಷೆಗೆ ಬದಲಾಯಿಸಲಾಗಿದೆ. ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?' },
    { name: 'Malayalam', label: '🌐 മലയാളം (Malayalam)', code: 'ml-IN', tts: 'ml', aliases: ['malayalam', 'മലയാളം', 'మలయాళం'], greeting: 'മലയാളം ഭാഷയിലേക്ക് മാറ്റിയിരിക്കുന്നു. എങ്ങനെ സഹായിക്കാം?' },
    { name: 'Bengali', label: '🌐 বাংলা (Bengali)', code: 'bn-IN', tts: 'bn', aliases: ['bengali', 'bangla', 'বাংলা'], greeting: 'বাংলা ভাষায় পরিবর্তন করা হয়েছে। আমি আপনাকে কীভাবে সাহায্য করতে পারি?' },
    { name: 'Marathi', label: '🌐 मराठी (Marathi)', code: 'mr-IN', tts: 'mr', aliases: ['marathi', 'मराठी'], greeting: 'मराठी भाषेत बदलले आहे. मी तुम्हाला कशी मदत करू शकतो?' },
    { name: 'Gujarati', label: '🌐 ગુજરાતી (Gujarati)', code: 'gu-IN', tts: 'gu', aliases: ['gujarati', 'ગુજરાતી'], greeting: 'ગુજરાતી ભાષામાં બદલાઈ ગયું છે. હું તમને કેવી રીતે મદદ કરી શકું?' },
    { name: 'Punjabi', label: '🌐 ਪੰਜਾਬੀ (Punjabi)', code: 'pa-IN', tts: 'pa', aliases: ['punjabi', 'ਪੰਜਾਬੀ'], greeting: 'ਪੰਜਾਬੀ ਭਾਸ਼ਾ ਵਿੱਚ ਬਦਲ ਦਿੱਤਾ ਗਿਆ ਹੈ। ਮੈਂ ਤੁਹਾਡੀ ਕਿਵੇਂ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?' },
    { name: 'Urdu', label: '🌐 اردو (Urdu)', code: 'ur-PK', tts: 'ur', aliases: ['urdu', 'اردو'], greeting: 'زبان اردو میں تبدیل کر دی گئی ہے۔ میں آپ کی کیا مدد کر سکتا ہوں؟' },
    { name: 'Spanish', label: '🌐 Español (Spanish)', code: 'es-ES', tts: 'es', aliases: ['spanish', 'espanol', 'español'], greeting: 'He cambiado al español. ¿En qué puedo ayudarte?' },
    { name: 'French', label: '🌐 Français (French)', code: 'fr-FR', tts: 'fr', aliases: ['french', 'francais', 'français'], greeting: 'Langue changée en français. Comment puis-je vous aider ?' },
    { name: 'German', label: '🌐 Deutsch (German)', code: 'de-DE', tts: 'de', aliases: ['german', 'deutsch'], greeting: 'Auf Deutsch umgestellt. Wie kann ich dir helfen?' },
    { name: 'Japanese', label: '🌐 日本語 (Japanese)', code: 'ja-JP', tts: 'ja', aliases: ['japanese', 'nihongo', '日本語'], greeting: '日本語に切り替えました。何かお手伝いできますか？' },
    { name: 'Korean', label: '🌐 한국어 (Korean)', code: 'ko-KR', tts: 'ko', aliases: ['korean', 'hangul', '한국어'], greeting: '한국어로 변경되었습니다. 무엇을 도와드릴까요?' },
    { name: 'Chinese', label: '🌐 中文 (Chinese)', code: 'zh-CN', tts: 'zh-CN', aliases: ['chinese', 'mandarin', '中文'], greeting: '已切换为中文。请问有什么可以帮您？' },
    { name: 'Arabic', label: '🌐 العربية (Arabic)', code: 'ar-SA', tts: 'ar', aliases: ['arabic', 'العربية'], greeting: 'تم التبديل إلى اللغة العربية. كيف يمكنني مساعدتك؟' },
    { name: 'Russian', label: '🌐 Русский (Russian)', code: 'ru-RU', tts: 'ru', aliases: ['russian', 'русский'], greeting: 'Язык переключён на русский. Чем я могу помочь?' },
    { name: 'Portuguese', label: '🌐 Português', code: 'pt-BR', tts: 'pt', aliases: ['portuguese', 'portugues'], greeting: 'Idioma alterado para português. Como posso ajudar?' },
    { name: 'Italian', label: '🌐 Italiano', code: 'it-IT', tts: 'it', aliases: ['italian', 'italiano'], greeting: 'Lingua cambiata in italiano. Come posso aiutarti?' },
    { name: 'Odia', code: 'or-IN', tts: 'or', aliases: ['odia', 'oriya'] },
    { name: 'Assamese', code: 'as-IN', tts: 'as', aliases: ['assamese'] },
    { name: 'Sanskrit', code: 'sa-IN', tts: 'hi', aliases: ['sanskrit'] },
    { name: 'Nepali', code: 'ne-NP', tts: 'ne', aliases: ['nepali'] },
    { name: 'Sinhala', code: 'si-LK', tts: 'si', aliases: ['sinhala'] },
    { name: 'Dutch', code: 'nl-NL', tts: 'nl', aliases: ['dutch', 'nederlands'] },
    { name: 'Turkish', code: 'tr-TR', tts: 'tr', aliases: ['turkish', 'turkce'] },
    { name: 'Thai', code: 'th-TH', tts: 'th', aliases: ['thai'] },
    { name: 'Vietnamese', code: 'vi-VN', tts: 'vi', aliases: ['vietnamese'] },
    { name: 'Indonesian', code: 'id-ID', tts: 'id', aliases: ['indonesian', 'bahasa indonesia'] },
    { name: 'Malay', code: 'ms-MY', tts: 'ms', aliases: ['malay', 'bahasa melayu'] },
    { name: 'Filipino', code: 'fil-PH', tts: 'tl', aliases: ['filipino', 'tagalog'] },
    { name: 'Polish', code: 'pl-PL', tts: 'pl', aliases: ['polish'] },
    { name: 'Ukrainian', code: 'uk-UA', tts: 'uk', aliases: ['ukrainian'] },
    { name: 'Swedish', code: 'sv-SE', tts: 'sv', aliases: ['swedish'] },
    { name: 'Norwegian', code: 'nb-NO', tts: 'no', aliases: ['norwegian'] },
    { name: 'Danish', code: 'da-DK', tts: 'da', aliases: ['danish'] },
    { name: 'Finnish', code: 'fi-FI', tts: 'fi', aliases: ['finnish'] },
    { name: 'Greek', code: 'el-GR', tts: 'el', aliases: ['greek'] },
    { name: 'Hebrew', code: 'he-IL', tts: 'iw', aliases: ['hebrew'] },
    { name: 'Persian', code: 'fa-IR', tts: 'fa', aliases: ['persian', 'farsi'] },
    { name: 'Swahili', code: 'sw-KE', tts: 'sw', aliases: ['swahili'] },
    { name: 'Czech', code: 'cs-CZ', tts: 'cs', aliases: ['czech'] },
    { name: 'Romanian', code: 'ro-RO', tts: 'ro', aliases: ['romanian'] },
    { name: 'Hungarian', code: 'hu-HU', tts: 'hu', aliases: ['hungarian'] },
    { name: 'Latin', code: 'la', tts: 'la', aliases: ['latin'] }
  ];

  const RESERVED_NON_LANGS = new Set([
    'child', 'teen', 'adult', 'standard', 'personal', 'professional', 'pro',
    'study', 'bro', 'stage', 'sir', 'title', 'name',
    'panic', 'shield', 'yield', 'field', 'offline', 'online', 'dark', 'light', 'quiz',
    'document', 'documents', 'max', 'me', 'you', 'him', 'her', 'us',
    'key', 'model', 'pin', 'backup', 'default', 'normal'
  ]);

  const DEFAULT_QUIZ = [
    {
      q: 'What does HTTPS stand for?',
      options: ['A) HyperText Transfer Protocol Secure', 'B) High Tech Transfer System', 'C) Hyper Tool Text Server'],
      answer: 'a',
      keywords: ['secure', 'hypertext transfer protocol secure']
    },
    {
      q: 'Which data structure follows LIFO (Last In, First Out)?',
      options: ['A) Queue', 'B) Stack', 'C) Linked List'],
      answer: 'b',
      keywords: ['stack']
    },
    {
      q: 'What does API stand for?',
      options: ['A) App Program Index', 'B) Application Programming Interface', 'C) Automated Protocol Input'],
      answer: 'b',
      keywords: ['application programming interface']
    }
  ];

  const DEFAULT_FLASHCARDS = [
    'Stack: Follows LIFO. Operations are push, pop, and peek.',
    'Queue: Follows FIFO. Elements enter at rear and leave at front.',
    'OOP Pillars: Encapsulation, Abstraction, Inheritance, and Polymorphism.',
    'Phishing Defense: Always verify HTTPS, check exact domain spelling, and never enter OTP on unverified links.'
  ];

  const DEFAULT_FAQS = [
    { match: ['fest schedule', 'fest events', 'polytechnic fest schedule'], reply: 'Fest showcase timings are managed locally in commands.js. Update commands.js for exact Polytechnic Fest schedules.' },
    { match: ['fest stall', 'stall location', 'stall number', 'campus stalls'], reply: 'Fest stall locations and campus directions are loaded from commands.js with zero internet required.' }
  ];

  let activeMood = 'personal';
  let quizState = null;
  let flashcardIdx = 0;
  let activeTimerId = null;

  // Persistent Progress State (Synced to LocalStorage + Cloudflare KV Server)
  let savedMessages = [];
  let dbSaveTimer = null;
  let isRestoring = false;
  let dispatchingInput = 0;

  try {
    const saved = localStorage.getItem(MOOD_STORAGE);
    if (saved === 'personal' || saved === 'professional') activeMood = saved;
  } catch (_) {}

  function getSyncUserId() {
    try { return localStorage.getItem(SYNC_USER_KEY) || 'default'; } catch (_) { return 'default'; }
  }

  function buildProgressSnapshot() {
    const lang = window.MAX_AI?.getLanguage?.() || { name: 'English', code: 'en-IN' };
    return {
      updatedAt: Date.now(),
      mood: activeMood,
      proTitle: window.MAX_AI?.getProTitle?.() || 'Sir',
      langName: lang.name,
      langCode: lang.code,
      shieldActive: Boolean(window.MAX_SHIELD?.isActive),
      messages: savedMessages.slice(-45),
      aiHistory: window.MAX_AI?.getHistory?.() || []
    };
  }

  function saveProgressLocal(snapshot) {
    try {
      localStorage.setItem(PROGRESS_LOCAL_KEY, JSON.stringify(snapshot));
    } catch (_) {}
  }

  /* Save progress to Cloudflare Database Server (keepalive=true survives pressing "X"!) */
  function saveProgressToCloud(isClosing) {
    const snapshot = buildProgressSnapshot();
    saveProgressLocal(snapshot);

    const proxyBase = window.MAX_AI?.getProxyUrl?.() || '';
    if (!proxyBase || !navigator.onLine) return;

    const payloadStr = JSON.stringify({
      userId: getSyncUserId(),
      data: snapshot
    });
    const endpoint = `${proxyBase}/db/save`;

    if (isClosing) {
      try {
        if (navigator.sendBeacon) {
          const ok = navigator.sendBeacon(endpoint, new Blob([payloadStr], { type: 'text/plain' }));
          if (ok) return;
        }
      } catch (_) {}
      try {
        fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: payloadStr,
          keepalive: true
        }).catch(() => {});
      } catch (_) {}
      return;
    }

    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: payloadStr
    })
      .then((r) => r.json().catch(() => ({})))
      .then((res) => {
        if (res && res.ok === false && res.error) {
          window.MAX_UI?.addAuditLog(`Cloud DB note: ${res.error}`, 'warn');
        }
      })
      .catch(() => {});
  }

  function scheduleProgressSave() {
    if (isRestoring) return;
    saveProgressLocal(buildProgressSnapshot());
    if (dbSaveTimer) clearTimeout(dbSaveTimer);
    dbSaveTimer = setTimeout(() => {
      dbSaveTimer = null;
      saveProgressToCloud(false);
    }, 550);
  }

  function applyRestoredSnapshot(snap, sourceLabel) {
    if (!snap || typeof snap !== 'object') return;
    isRestoring = true;
    try {
      if (snap.mood === 'personal' || snap.mood === 'professional') {
        activeMood = snap.mood;
        try { localStorage.setItem(MOOD_STORAGE, activeMood); } catch (_) {}
      }
      if (snap.proTitle) {
        window.MAX_AI?.setProTitle?.(snap.proTitle);
      }
      if (snap.langName && snap.langCode) {
        window.MAX_AI?.setLanguage?.(snap.langName, snap.langCode);
      }
      if (Array.isArray(snap.aiHistory)) {
        window.MAX_AI?.setHistory?.(snap.aiHistory);
      }
      if (typeof snap.shieldActive === 'boolean' && Boolean(window.MAX_SHIELD?.isActive) !== snap.shieldActive) {
        try { window.MAX_SHIELD?.setActive?.(snap.shieldActive); } catch (_) {}
      }
      syncMoodButtonsUI();

      if (Array.isArray(snap.messages) && snap.messages.length) {
        savedMessages = snap.messages.slice(-45);
        window.MAX_UI?.hydrateMessages?.(savedMessages);
      }
      window.MAX_UI?.addAuditLog(`Progress restored from ${sourceLabel} (${savedMessages.length} msgs).`, 'safe');
    } finally {
      isRestoring = false;
    }
  }

  async function restoreProgressOnBoot() {
    if (window.MAX_AUTH) return;

    let localSnap = null;
    try {
      localSnap = JSON.parse(localStorage.getItem(PROGRESS_LOCAL_KEY) || 'null');
    } catch (_) {}

    if (localSnap && localSnap.updatedAt) {
      applyRestoredSnapshot(localSnap, 'Local Cache');
    }

    const proxyBase = window.MAX_AI?.getProxyUrl?.() || '';
    if (!proxyBase || !navigator.onLine) return;

    try {
      const res = await fetch(`${proxyBase}/db/load?userId=${encodeURIComponent(getSyncUserId())}`);
      const json = await res.json().catch(() => ({}));
      if (json?.ok && json.data && json.data.updatedAt) {
        const localTs = Number(localSnap?.updatedAt) || 0;
        const serverTs = Number(json.data.updatedAt) || 0;
        if (serverTs > localTs || !localSnap) {
          applyRestoredSnapshot(json.data, 'Cloud Database');
          saveProgressLocal(json.data);
        } else {
          window.MAX_UI?.addAuditLog('Cloud Database linked & up to date.', 'safe');
        }
      } else if (json && json.ok === false && json.error) {
        window.MAX_UI?.addAuditLog(`Cloud DB: ${json.error}`, 'warn');
      }
    } catch (_) {}
  }

  function recordMessage(sender, text) {
    if (isRestoring || !text) return;
    savedMessages.push({ sender: sender || 'max', text: String(text), ts: Date.now() });
    if (savedMessages.length > 45) savedMessages.splice(0, savedMessages.length - 45);
    scheduleProgressSave();
  }

  function getActiveMood() {
    return activeMood;
  }

  function updateTopModeChip() {
    const chip = document.getElementById('active-mode-chip');
    if (!chip) return;
    if (activeMood === 'professional') {
      const title = (window.MAX_AI?.getProTitle?.() || 'Sir').toUpperCase();
      chip.textContent = `PRO · ${title}`;
    } else {
      chip.textContent = 'PERSONAL';
    }
  }

  function syncMoodButtonsUI() {
    document.querySelectorAll('#mood-selector .mood-btn[data-mood]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mood === activeMood);
    });
    const titleBtn = document.getElementById('max-pro-title-btn');
    if (titleBtn) {
      titleBtn.textContent = `✎ ${window.MAX_AI?.getProTitle?.() || 'Sir'}`;
      titleBtn.style.display = activeMood === 'professional' ? 'inline-flex' : 'none';
    }
    updateTopModeChip();
  }

  function enforceProTitle(text) {
    if (activeMood !== 'professional') return text;
    const title = window.MAX_AI?.getProTitle?.() || 'Sir';
    const clean = String(text || '').trim();
    if (!clean) return clean;

    const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const alreadyEnds = new RegExp(`(?:^|[\\s,])${escaped}[.!?\\u0964\\u3002]?$`, 'i');
    if (alreadyEnds.test(clean)) return clean;

    const puncMatch = clean.match(/([.!?\u0964\u3002]+)$/);
    if (puncMatch) {
      const punc = puncMatch[1];
      const body = clean.slice(0, -punc.length).trimEnd();
      return `${body}, ${title}${punc}`;
    }
    return `${clean}, ${title}.`;
  }

  function detectScriptLang(text, fallbackCode) {
    if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
    if (/[\u0900-\u097F]/.test(text)) return 'hi';
    if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
    if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
    if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
    if (/[\u0980-\u09FF]/.test(text)) return 'bn';
    if (/[\u0A80-\u0AFF]/.test(text)) return 'gu';
    if (/[\u0A00-\u0A7F]/.test(text)) return 'pa';
    if (/[\u0600-\u06FF]/.test(text)) return fallbackCode?.startsWith('ur') ? 'ur' : 'ar';
    if (/[\u3040-\u30FF]/.test(text)) return 'ja';
    if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
    if (/[\u4E00-\u9FFF]/.test(text)) return 'zh-CN';
    if (/[\u0400-\u04FF]/.test(text)) return 'ru';

    const code = String(fallbackCode || 'en-IN');
    const matched = WORLD_LANGUAGES.find((l) => l.code.toLowerCase() === code.toLowerCase());
    if (matched?.tts) return matched.tts;
    return code.toLowerCase() === 'zh-cn' ? 'zh-CN' : code.split('-')[0].toLowerCase();
  }

  function installGlobalTTS() {
    let cachedVoices = [];
    let isSpeakingNow = false;
    let speakRunId = 0;
    let audioUnlocked = false;
    const sharedAudio = new Audio();
    sharedAudio.preload = 'auto';

    function unlockAudio() {
      if (audioUnlocked || isSpeakingNow) return;
      audioUnlocked = true;
      try {
        sharedAudio.muted = true;
        sharedAudio.src = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
        const p = sharedAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => { sharedAudio.pause(); sharedAudio.muted = false; }).catch(() => { sharedAudio.muted = false; });
        } else {
          sharedAudio.muted = false;
        }
      } catch (_) {
        sharedAudio.muted = false;
      }
    }
    window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { once: true, passive: true });

    const refreshVoices = () => {
      if ('speechSynthesis' in window) {
        cachedVoices = window.speechSynthesis.getVoices() || [];
      }
    };
    refreshVoices();
    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = refreshVoices;
    }

    function pickNativeVoice(langCode, ttsLang) {
      if (!cachedVoices.length) refreshVoices();
      const target = String(langCode || 'en-IN').toLowerCase();
      const base = String(ttsLang || target.split('-')[0]).toLowerCase().split('-')[0];
      const exact = cachedVoices.filter((v) => v.lang.toLowerCase() === target);
      if (exact.length) return exact.find((v) => /natural|online|google/i.test(v.name)) || exact[0];
      const prefix = cachedVoices.filter(
        (v) => v.lang.toLowerCase().startsWith(`${base}-`) || v.lang.toLowerCase() === base
      );
      if (prefix.length) return prefix.find((v) => /natural|online|google/i.test(v.name)) || prefix[0];
      return null;
    }

    function splitIntoChunks(text, maxLen) {
      const clean = String(text || '').replace(/\s+/g, ' ').trim();
      if (!clean) return [];
      const rawSentences = clean.match(/[^.!?\u0964\u3002\u061f]+[.!?\u0964\u3002\u061f]*\s*/g) || [clean];
      const chunks = [];
      let buf = '';
      for (const s of rawSentences) {
        if (s.length > maxLen) {
          if (buf.trim()) { chunks.push(buf.trim()); buf = ''; }
          const words = s.split(/\s+/);
          let wbuf = '';
          for (const w of words) {
            if ((wbuf + ' ' + w).trim().length > maxLen && wbuf.trim()) {
              chunks.push(wbuf.trim());
              wbuf = w;
            } else {
              wbuf = (wbuf + ' ' + w).trim();
            }
          }
          if (wbuf.trim()) chunks.push(wbuf.trim());
        } else if ((buf + s).length > maxLen && buf.trim()) {
          chunks.push(buf.trim());
          buf = s;
        } else {
          buf += s;
        }
      }
      if (buf.trim()) chunks.push(buf.trim());
      return chunks;
    }

    const origStop = window.MAX_VOICE?.stop?.bind(window.MAX_VOICE);

    function finishSpeaking() {
      isSpeakingNow = false;
      if (!window.MAX_VOICE_IN?.isActive?.()) {
        window.MAX_UI?.setState(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
      }
    }

    function stopAll() {
      speakRunId += 1;
      isSpeakingNow = false;
      try {
        sharedAudio.onended = null;
        sharedAudio.onerror = null;
        sharedAudio.pause();
        sharedAudio.removeAttribute('src');
        sharedAudio.load();
      } catch (_) {}
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
      try { origStop?.(); } catch (_) {}
      if (!window.MAX_VOICE_IN?.isActive?.()) {
        window.MAX_UI?.setState(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
      }
    }

    function speakViaNativeVoice(chunks, voice, langCode, runId) {
      if (!('speechSynthesis' in window)) { finishSpeaking(); return; }
      const isPro = activeMood === 'professional';
      window.MAX_UI?.addAuditLog(`Voice: Native (${voice ? voice.name : langCode})${isPro ? ' [Crystal Clear]' : ''}`, 'safe');

      const next = (idx) => {
        if (runId !== speakRunId) return;
        if (idx >= chunks.length) { finishSpeaking(); return; }
        let settled = false;
        const advance = () => {
          if (settled || runId !== speakRunId) return;
          settled = true;
          clearTimeout(watchdog);
          next(idx + 1);
        };
        const utter = new SpeechSynthesisUtterance(chunks[idx]);
        utter.lang = voice ? voice.lang : langCode;
        if (voice) utter.voice = voice;
        utter.rate = isPro ? 0.92 : 1.0;
        utter.pitch = 1.0;
        utter.onend = advance;
        utter.onerror = advance;
        const watchdog = setTimeout(advance, Math.max(5000, chunks[idx].length * 140));
        try {
          window.speechSynthesis.speak(utter);
        } catch (_) {
          clearTimeout(watchdog);
          finishSpeaking();
        }
      };
      next(0);
    }

    function buildAudioUrls(chunk, ttsLang) {
      const q = encodeURIComponent(chunk);
      const tl = encodeURIComponent(ttsLang);
      const urls = [
        { label: 'Direct Google TTS (gtx)', url: `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&q=${q}` },
        { label: 'Direct Google TTS (tw-ob)', url: `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&q=${q}` }
      ];
      const proxyBase = window.MAX_AI?.getProxyUrl?.() || '';
      if (proxyBase) {
        urls.push({ label: 'Cloudflare TTS Proxy', url: `${proxyBase}/tts?tl=${tl}&q=${q}` });
      }
      return urls;
    }

    function speakViaMultiCloudAudio(chunks, ttsLang, runId) {
      if (!navigator.onLine) {
        window.MAX_UI?.addAuditLog('Offline mode: non-English voice requires OS voice pack.', 'warn');
        finishSpeaking();
        return;
      }
      let loggedSuccess = false;
      const isPro = activeMood === 'professional';

      const playChunk = (chunkIdx) => {
        if (runId !== speakRunId) return;
        if (chunkIdx >= chunks.length) { finishSpeaking(); return; }

        const candidates = buildAudioUrls(chunks[chunkIdx], ttsLang);
        const tryUrl = (urlIdx) => {
          if (runId !== speakRunId) return;
          if (urlIdx >= candidates.length) { finishSpeaking(); return; }

          const candidate = candidates[urlIdx];
          sharedAudio.muted = false;
          sharedAudio.onended = () => playChunk(chunkIdx + 1);
          sharedAudio.onerror = () => tryUrl(urlIdx + 1);
          sharedAudio.src = candidate.url;
          sharedAudio.load();

          try {
            sharedAudio.preservesPitch = true;
            sharedAudio.playbackRate = isPro ? 0.94 : 1.0;
          } catch (_) {}

          const p = sharedAudio.play();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              if (!loggedSuccess && runId === speakRunId) {
                loggedSuccess = true;
                window.MAX_UI?.addAuditLog(`Voice OK: ${candidate.label} (${ttsLang})`, 'safe');
              }
            }).catch(() => tryUrl(urlIdx + 1));
          }
        };
        tryUrl(0);
      };
      playChunk(0);
    }

    function speakGlobal(text, forcedLangCode) {
      const clean = String(text || '').trim();
      if (!clean) return;

      // Pause mic before speaking so MAX never listens to its own speaker
      window.MAX_VOICE_IN?.stop?.();
      stopAll();

      const runId = speakRunId;
      const saved = window.MAX_AI?.getLanguage?.() || { name: 'English', code: 'en-IN' };
      const langCode = forcedLangCode || saved.code || 'en-IN';
      const ttsLang = detectScriptLang(clean, langCode);
      const isNonLatin = /[^\u0000-\u007F]/.test(clean);
      const chunks = splitIntoChunks(clean, isNonLatin ? 95 : 165);
      if (!chunks.length) return;

      isSpeakingNow = true;
      window.MAX_UI?.setState('speaking');

      const nativeVoice = pickNativeVoice(langCode, ttsLang);
      if (nativeVoice) {
        speakViaNativeVoice(chunks, nativeVoice, langCode, runId);
        return;
      }
      speakViaMultiCloudAudio(chunks, ttsLang, runId);
    }

    window.MAX_VOICE = Object.assign(window.MAX_VOICE || {}, {
      speak: speakGlobal,
      stop: stopAll,
      isSpeaking: () => isSpeakingNow || (window.speechSynthesis && window.speechSynthesis.speaking)
    });
  }

  function pushChat(sender, text) {
    if (!text) return;
    window.MAX_UI?.addMessage(sender, text);
    recordMessage(sender, text);
  }

  function pushUserInput(text) {
    if (!dispatchingInput) pushChat('user', text);
  }

  function say(text, sender, forcedLangCode) {
    if (!text) return;
    const role = sender || 'max';
    const finalText = role === 'max' || role === 'alert' ? enforceProTitle(text) : text;
    pushChat(role, finalText);
    window.MAX_VOICE?.speak(finalText, forcedLangCode);
  }

  function setupDualMoodUI() {
    const container = document.getElementById('mood-selector');
    if (container) {
      container.innerHTML = '';

      const personalBtn = document.createElement('button');
      personalBtn.type = 'button';
      personalBtn.className = 'mood-btn';
      personalBtn.dataset.mood = 'personal';
      personalBtn.textContent = 'Personal';

      const proBtn = document.createElement('button');
      proBtn.type = 'button';
      proBtn.className = 'mood-btn';
      proBtn.dataset.mood = 'professional';
      proBtn.textContent = 'Professional';

      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.id = 'max-pro-title-btn';
      titleBtn.className = 'mood-btn';
      titleBtn.title = 'Click to change how M.A.X. addresses you (Default: Sir)';
      titleBtn.style.cssText = 'font-size:11px; padding:4px 9px; opacity:0.9; border:1px dashed rgba(86,204,242,0.45); margin-left:2px;';
      titleBtn.textContent = `✎ ${window.MAX_AI?.getProTitle?.() || 'Sir'}`;

      personalBtn.addEventListener('click', () => switchMood('personal', true));
      proBtn.addEventListener('click', () => switchMood('professional', true));

      titleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const current = window.MAX_AI?.getProTitle?.() || 'Sir';
        const entered = window.prompt(
          'Professional Mode lo M.A.X. mimmalni emani pilavali? (Empty ga vadilithe default "Sir" set avuthundhi)',
          current
        );
        if (entered === null) return;
        const updated = window.MAX_AI?.setProTitle(entered) || 'Sir';
        syncMoodButtonsUI();
        scheduleProgressSave();
        say(`Understood. From now on, I will address you as ${updated}.`, 'max', 'en-IN');
      });

      container.appendChild(personalBtn);
      container.appendChild(proBtn);
      container.appendChild(titleBtn);
    }

    window.MAX_UI = window.MAX_UI || {};
    window.MAX_UI.getActiveMood = getActiveMood;
    syncMoodButtonsUI();
  }

  function localizedMoodReply(mood) {
    const langName = (window.MAX_AI?.getLanguage?.()?.name || 'English').toLowerCase();
    const title = window.MAX_AI?.getProTitle?.() || 'Sir';

    if (mood === 'professional') {
      if (langName === 'telugu') return `ప్రొఫెషనల్ మోడ్ ఆన్ చేశాను. ఇకపై ప్రతి సమాధానం స్పష్టంగా అందిస్తాను, ${title}.`;
      if (langName === 'tenglish') return `Professional mode on chesa. Prathi reply crystal clear ga untundhi, ${title}.`;
      if (langName === 'hindi') return `प्रोफेशनल मोड चालू कर दिया गया है। अब हर उत्तर स्पष्ट रूप से दिया जाएगा, ${title}.`;
      return `Professional mode activated. Every response will be delivered with crystal clarity, ${title}.`;
    }

    if (langName === 'telugu') return 'పర్సనల్ మోడ్ ఆన్ చేశాను. ఫ్రెండ్లీగా ఏదైనా అడగండి!';
    if (langName === 'tenglish') return 'Personal mode on chesa bro! Friendly ga edaina adugu.';
    if (langName === 'hindi') return 'पर्सनल मोड चालू कर दिया गया है। आप मुझसे कुछ भी पूछ सकते हैं!';
    return 'Personal mode activated! Friendly all-rounder mode is ready—what can I help you with?';
  }

  function switchMood(mood, announce) {
    const normalized = mood === 'professional' ? 'professional' : 'personal';
    activeMood = normalized;
    try { localStorage.setItem(MOOD_STORAGE, activeMood); } catch (_) {}
    window.MAX_AI?.clearHistory?.();
    syncMoodButtonsUI();
    scheduleProgressSave();
    window.MAX_UI?.addAuditLog(
      `Persona switched to ${activeMood.toUpperCase()}${activeMood === 'professional' ? ` (${window.MAX_AI?.getProTitle?.() || 'Sir'})` : ''} mode.`,
      'safe'
    );
    if (announce) say(localizedMoodReply(activeMood));
  }

  function injectLanguagePicker() {
    if (document.getElementById('max-lang-picker')) return;
    const anchor = document.getElementById('active-mode-chip') || document.getElementById('mood-selector');
    if (!anchor || !anchor.parentElement) return;

    const select = document.createElement('select');
    select.id = 'max-lang-picker';
    select.title = 'Switch M.A.X. Language (Voice + AI + Mic)';
    select.setAttribute('aria-label', 'Select AI Language');
    select.style.cssText = [
      'appearance: none',
      '-webkit-appearance: none',
      'background: rgba(10, 26, 46, 0.88)',
      'color: #d9f6ff',
      'border: 1px solid rgba(86, 204, 242, 0.38)',
      'border-radius: 999px',
      'padding: 5px 12px',
      'font-size: 12px',
      'font-weight: 600',
      'letter-spacing: 0.3px',
      'cursor: pointer',
      'outline: none',
      'backdrop-filter: blur(12px)',
      'margin-right: 6px'
    ].join(';');

    WORLD_LANGUAGES.filter((l) => l.label).forEach((lang) => {
      const opt = document.createElement('option');
      opt.value = `${lang.name}|${lang.code}`;
      opt.dataset.name = lang.name;
      opt.textContent = lang.label;
      opt.style.background = '#071423';
      opt.style.color = '#e6f7ff';
      select.appendChild(opt);
    });

    const saved = window.MAX_AI?.getLanguage?.() || { name: 'English', code: 'en-IN' };
    const initOpt = Array.from(select.options).find(
      (o) => o.dataset.name.toLowerCase() === saved.name.toLowerCase()
    );
    if (initOpt) select.value = initOpt.value;

    select.addEventListener('change', () => {
      const [name, code] = select.value.split('|');
      const info = WORLD_LANGUAGES.find((l) => l.name === name);
      window.MAX_AI?.setLanguage(name, code);
      scheduleProgressSave();
      say(info?.greeting || `Switched to ${name}.`, 'max', code);
    });

    anchor.parentElement.insertBefore(select, anchor);
  }

  function matchLanguageSwitch(cleanText) {
    const lower = cleanText.toLowerCase().trim();
    if (lower === 'reset language' || lower === 'default language') return WORLD_LANGUAGES[0];

    if (/(?:లో\s*(?:మాట్లాడు|చెప్పు|మార్చు)|భాష|में\s*(?:बात|बोलो)|भाषा)/.test(cleanText)) {
      for (const lang of WORLD_LANGUAGES) {
        if (lang.aliases.some((a) => cleanText.toLowerCase().includes(a.toLowerCase()))) return lang;
      }
    }

    let candidate = '';
    const p1 = lower.match(
      /^(?:please\s+)?(?:change|chnage|switch|set|convert|talk|speak|reply|respond|chat)\s+(?:my\s+)?(?:language\s+)?(?:to|in|into|with)?\s*([a-z\u00C0-\u024F\u0900-\u0D7F\u3000-\u9FFF\uAC00-\uD7AF\u0600-\u06FF\s-]{2,28}?)(?:\s+language|\s+mode)?$/i
    );
    if (p1) candidate = p1[1].trim();

    if (!candidate) {
      const p2 = lower.match(
        /^([a-z\u00C0-\u024F\u0900-\u0D7F\s-]{2,24}?)\s+(?:lo\s+(?:matladu|matladandi|cheppu|cheppandi|talk|speak)|mein\s+(?:baat\s+karo|bolo|batao)|me\s+(?:baat\s+karo|bolo)|la\s+(?:pesu|pesunga)|language)$/i
      );
      if (p2) candidate = p2[1].trim();
    }

    if (!candidate) {
      const p3 = lower.match(/^([a-z\s-]{3,20})\s+mode$/i);
      if (p3) {
        const hit = WORLD_LANGUAGES.find((l) => l.aliases.includes(p3[1].trim()));
        if (hit) return hit;
      }
    }

    if (!candidate) return null;
    candidate = candidate.replace(/^(?:the|a|an|my|in|to|language)\s+/i, '').trim();
    if (!candidate || RESERVED_NON_LANGS.has(candidate)) return null;

    const found = WORLD_LANGUAGES.find(
      (l) => l.name.toLowerCase() === candidate || l.aliases.includes(candidate)
    );
    if (found) return found;

    const isExplicitLangCommand = /\b(language|change|chnage|switch|speak\s+in|talk\s+in|talk\s+to)\b/i.test(lower);
    if (isExplicitLangCommand && /^[a-zA-Z\s-]{3,22}$/.test(candidate) && candidate.split(/\s+/).length <= 2) {
      const titleName = candidate.replace(/\b\w/g, (c) => c.toUpperCase());
      return { name: titleName, code: 'en-US', tts: 'en', greeting: '' };
    }
    return null;
  }

  function localizedShieldReply(isOn) {
    const langName = (window.MAX_AI?.getLanguage?.()?.name || 'English').toLowerCase();
    if (langName === 'telugu') {
      return isOn
        ? 'ఏఐ షీల్డ్ మోడ్ ఆన్ చేశాను. మీ సెషన్ ఇప్పుడు సురక్షితంగా ఉంది.'
        : 'ఏఐ షీల్డ్ మోడ్ ఆఫ్ చేశాను.';
    }
    if (langName === 'tenglish') {
      return isOn ? 'AI Shield Mode on chesa! Session safe ga undhi.' : 'AI Shield Mode off chesa.';
    }
    if (langName === 'hindi') {
      return isOn
        ? 'एआई शील्ड मोड चालू कर दिया गया है। आपका सेशन अब सुरक्षित है।'
        : 'एआई शील्ड मोड बंद कर दिया गया है।';
    }
    return isOn ? 'AI Shield Mode active. Session theme shifted to Emerald.' : 'AI Shield Mode deactivated.';
  }

  function safeCalculate(raw) {
    const expr = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/^(?:please\s+)?(?:calculate|what\s+is|solve|compute|math)\s+/i, '')
      .replace(/\?+$/, '')
      .replace(/\bmultiplied by\b|\btimes\b|\binto\b/g, '*')
      .replace(/\bdivided by\b/g, '/')
      .replace(/\bplus\b/g, '+')
      .replace(/\bminus\b/g, '-')
      .replace(/(\d)\s*x\s*(\d)/g, '$1 * $2')
      .trim();

    if (!/^[0-9+\-*/().%\s]+$/.test(expr)) return null;
    if (!/\d\s*[+\-*/%]\s*\d/.test(expr)) return null;
    if (/^\d{4}\s*-\s*\d{4}$/.test(expr)) return null;

    try {
      const result = Function(`"use strict"; return (${expr});`)();
      if (typeof result === 'number' && Number.isFinite(result)) {
        return `${expr} equals ${Math.round(result * 10000) / 10000}.`;
      }
    } catch (_) {}
    return null;
  }

  function convertUnits(lower) {
    const m = lower.match(/convert\s+(-?\d+(?:\.\d+)?)\s*(km|m|cm|kg|g|c|celsius|f|fahrenheit|hr|hours?|min|minutes?|mb|kb)\s+(?:to|into)\s+(km|m|cm|kg|g|c|celsius|f|fahrenheit|hr|hours?|min|minutes?|mb|kb)/i);
    if (!m) return null;
    const val = parseFloat(m[1]);
    const from = m[2].toLowerCase().replace(/^celsius$/, 'c').replace(/^fahrenheit$/, 'f').replace(/^hours?$/, 'hr').replace(/^minutes?$/, 'min');
    const to = m[3].toLowerCase().replace(/^celsius$/, 'c').replace(/^fahrenheit$/, 'f').replace(/^hours?$/, 'hr').replace(/^minutes?$/, 'min');
    const map = {
      'km->m': val * 1000, 'm->km': val / 1000, 'm->cm': val * 100, 'cm->m': val / 100,
      'kg->g': val * 1000, 'g->kg': val / 1000, 'c->f': (val * 9) / 5 + 32, 'f->c': ((val - 32) * 5) / 9,
      'hr->min': val * 60, 'min->hr': val / 60, 'mb->kb': val * 1024, 'kb->mb': val / 1024
    };
    const key = `${from}->${to}`;
    if (!(key in map)) return null;
    return `${val} ${from} equals ${Math.round(map[key] * 1000) / 1000} ${to}.`;
  }

  function startLocalTimer(seconds, label) {
    if (activeTimerId) clearTimeout(activeTimerId);
    const secs = Math.max(1, Math.min(7200, Math.round(seconds)));
    if (window.MaxDeviceBridge?.setTimer) {
      try { window.MaxDeviceBridge.setTimer(secs, label); } catch (_) {}
    }
    activeTimerId = setTimeout(() => {
      activeTimerId = null;
      say(`${label} complete!`, 'alert');
    }, secs * 1000);
    const display = secs >= 60 ? `${Math.round(secs / 60)} minute(s)` : `${secs} second(s)`;
    return `${label} started for ${display}.`;
  }

  function checkOfflineDeviceAction(lower) {
    const checkAllow = (action) => {
      const verdict = window.MAX_AGE_POLICY?.isDeviceActionAllowed?.(action);
      if (verdict && !verdict.allowed) return { blocked: true, msg: verdict.reason };
      return { blocked: false };
    };
    const bridge = window.MaxDeviceBridge;
    const capDevice = window.Capacitor?.Plugins?.DeviceControl;
    const hasAction = /\b(turn|switch|toggle|set|open|check|show|get|what(?:'s| is)\s+my|increase|decrease|raise|lower|mute)\b/i.test(lower);

    if (/\b(?:flashlight|torch)\b|ఫ్లాష్.?లైట్|టార్చ్/i.test(lower) && (hasAction || /\b(on|off)\b|ఆన్|ఆఫ్/i.test(lower))) {
      const on = !/\boff\b|ఆఫ్|ఆపేయ్/.test(lower);
      if (capDevice?.setFlashlight) { capDevice.setFlashlight({ on }).catch(() => {}); return `Flashlight turned ${on ? 'ON' : 'OFF'}!`; }
      if (bridge?.setTorch) { bridge.setTorch(on); return `Flashlight turned ${on ? 'ON' : 'OFF'} offline.`; }
      return `Offline router matched: Flashlight ${on ? 'ON' : 'OFF'}. (Connect Android APK bridge for hardware torch.)`;
    }
    if (lower.includes('volume up') || lower.includes('increase volume')) {
      if (capDevice?.setVolume) { capDevice.setVolume({ action: 'up' }).catch(() => {}); return 'Volume increased.'; }
      if (bridge?.adjustVolume) { bridge.adjustVolume('up'); return 'Volume increased.'; }
      return 'Offline router matched: Volume UP (requires Android APK bridge).';
    }
    if (lower.includes('volume down') || lower.includes('decrease volume')) {
      if (capDevice?.setVolume) { capDevice.setVolume({ action: 'down' }).catch(() => {}); return 'Volume decreased.'; }
      if (bridge?.adjustVolume) { bridge.adjustVolume('down'); return 'Volume decreased.'; }
      return 'Offline router matched: Volume DOWN (requires Android APK bridge).';
    }
    if (lower.includes('mute volume') || lower === 'mute') {
      if (capDevice?.setVolume) { capDevice.setVolume({ action: 'mute' }).catch(() => {}); return 'Device muted.'; }
      if (bridge?.adjustVolume) { bridge.adjustVolume('mute'); return 'Device muted.'; }
      return 'Offline router matched: Mute (requires Android APK bridge).';
    }
    if (/\bbrightness\b/i.test(lower) && (hasAction || /\d{1,3}\s*%?|\b(low|high|max|min|up|down)\b/i.test(lower))) {
      const numMatch = lower.match(/\d{1,3}/);
      const val = numMatch ? Math.min(100, Number(numMatch[0])) : lower.includes('low') ? 20 : 90;
      if (capDevice?.setBrightness) {
        capDevice.setBrightness({ level: val }).catch(() => {});
        return `Brightness set to ${val} percent.`;
      }
      if (bridge?.setBrightness) { bridge.setBrightness(val); return `Brightness set to ${val} percent.`; }
      return `Offline router matched: Brightness ${val}% (requires Android APK bridge).`;
    }
    if (lower.includes('open camera')) {
      if (bridge?.openCamera) { bridge.openCamera(); return 'Opening camera offline.'; }
      return 'Offline router matched: Open Camera (available inside Android APK).';
    }
    if (/\bbattery\b|బ్యాటరీ/i.test(lower) && (hasAction || /^(?:battery|my battery|battery level|battery percentage)$/i.test(lower))) {
      if (bridge?.getBattery) return `Battery level is ${bridge.getBattery()} percent.`;
      if (typeof navigator.getBattery === 'function') {
        navigator.getBattery().then((b) => {
          say(`Battery level is ${Math.round(b.level * 100)} percent${b.charging ? ' and charging.' : '.'}`);
        }).catch(() => say('Battery info unavailable here.'));
        return '__ASYNC__';
      }
      return 'Battery info unavailable in this browser.';
    }
    if (/\b(?:wifi|wi-fi|bluetooth)\b/i.test(lower) && /\b(open|turn|switch|toggle|settings|panel|on|off)\b/i.test(lower)) {
      if (capDevice?.autoToggle) {
        const target = lower.includes('bluetooth') ? 'bluetooth' : 'wifi';
        const turnOn = !/\boff\b|ఆఫ్|ఆపేయ్/.test(lower);
        capDevice.autoToggle({ target, on: turnOn }).catch(() => {});
        return `${target === 'bluetooth' ? 'Bluetooth' : 'Wi-Fi'} ${turnOn ? 'ON' : 'OFF'} chesthunna bro!`;
      }
      if (bridge?.openConnectivityPanel) { bridge.openConnectivityPanel(); return 'Opening connectivity panel.'; }
      return 'Offline router matched: Connectivity panel (available inside Android APK).';
    }
    if (lower.includes('go home') || lower.includes('home screen')) {
      if (capDevice?.performGlobalAction) { capDevice.performGlobalAction({ action: 'home' }).catch(() => {}); return 'Returning home.'; }
      if (bridge?.performGlobalAction) { bridge.performGlobalAction('home'); return 'Returning home.'; }
      return 'Offline router matched: Home action (requires Android Accessibility bridge).';
    }
    if (lower.includes('go back')) {
      if (capDevice?.performGlobalAction) { capDevice.performGlobalAction({ action: 'back' }).catch(() => {}); return 'Going back.'; }
      if (bridge?.performGlobalAction) { bridge.performGlobalAction('back'); return 'Going back.'; }
      return 'Offline router matched: Back action (requires Android Accessibility bridge).';
    }
    if (lower.startsWith('set alarm')) {
      if (bridge?.setAlarm) { bridge.setAlarm(lower.replace('set alarm', '').trim(), 'M.A.X. Alarm'); return 'Alarm request sent offline.'; }
      return 'Offline router matched: Set Alarm (available inside Android APK).';
    }
    if (lower.includes('pomodoro') || lower.includes('25 minute timer')) {
      return startLocalTimer(25 * 60, 'Pomodoro focus timer');
    }
    const timerMatch = lower.match(/(?:set|start)\s+(?:a\s+)?timer\s+(?:for\s+)?(\d+)\s*(second|sec|s|minute|min|m)/);
    if (timerMatch) {
      const amount = Number(timerMatch[1]);
      return startLocalTimer(timerMatch[2].startsWith('m') ? amount * 60 : amount, 'Timer');
    }

    const callMatch = lower.match(/^call\s+(.+)/);
    if (callMatch && !/^call\s+me\b/i.test(lower)) {
      const gate = checkAllow('call');
      if (gate.blocked) return `__ALERT__${gate.msg}`;
      if (bridge?.dialOrSms) { bridge.dialOrSms('call', callMatch[1].trim(), ''); return `Dialing ${callMatch[1].trim()}.`; }
      return `Offline router matched: Call ${callMatch[1].trim()} (works in Android APK).`;
    }
    const smsMatch = lower.match(/^sms\s+(\S+)\s*(.*)/);
    if (smsMatch) {
      const gate = checkAllow('sms');
      if (gate.blocked) return `__ALERT__${gate.msg}`;
      if (bridge?.dialOrSms) { bridge.dialOrSms('sms', smsMatch[1], smsMatch[2] || ''); return `Preparing SMS to ${smsMatch[1]}.`; }
      return `Offline router matched: SMS to ${smsMatch[1]} (works in Android APK).`;
    }
    const openMatch = lower.match(/^open\s+([a-z0-9\s]{2,25})$/);
    if (openMatch && !openMatch[1].includes('document')) {
      const appName = openMatch[1].trim();
      const gate = checkAllow('open_app');
      if (gate.blocked) return `__ALERT__${gate.msg}`;
      if (bridge?.openApp) { bridge.openApp(appName); return `Opening ${appName} offline.`; }
      return `Offline router matched: Open ${appName} (available inside Android APK).`;
    }
    return null;
  }

  function getQuizBank() {
    const bank = window.MAX_COMMANDS?.quizBank;
    return Array.isArray(bank) && bank.length >= 1 ? bank : DEFAULT_QUIZ;
  }

  function getFlashcards() {
    const cards = window.MAX_COMMANDS?.flashcards;
    return Array.isArray(cards) && cards.length >= 1 ? cards : DEFAULT_FLASHCARDS;
  }

  function askCurrentQuizQuestion() {
    const item = quizState.items[quizState.index];
    say(`Question ${quizState.index + 1} of ${quizState.items.length}: ${item.q} ${item.options.join(', ')}`);
  }
/* ---- M.A.X. v6.0 Priority Voice/Chat Interceptor ---- */
 /* ---- M.A.X. v6.2 Universal Cross-Language + Shield + Wake Interceptor (Supports Native & Transliterated Scripts) ---- */
  const LANG_MAP_V6 = [
    { name: 'English', code: 'en-IN', re: /(\b(english|inglish|eng)\b|ఇంగ్లీష్|ఇంగ్లిష్|ఆంగ్లం|इंग्लिश|अंग्रेजी|अंग्रेज़ी|இங்கிலீஷ்|ஆங்கிலம்|ಇಂಗ್ಲಿಷ್)/i, reply: '`Language switched to English.` How can I help you?' },
    { name: 'Telugu', code: 'te-IN', re: /(\b(telugu|telgu|tel)\b|తెలుగు|तेलुगु|तेलुगू|தெலுங்கு|ತೆಲುಗು)/i, reply: '`భాష తెలుగులోకి మార్చబడింది.` ఇప్పుడు మీరు ఏమైనా అడగవచ్చు!' },
    { name: 'Tenglish', code: 'tenglish', re: /(\b(tenglish|tinglish)\b|టెంగ్లిష్|తెంగ్లిష్|टेंग्लिश)/i, reply: '`Language Tenglish loki change aindhi bro!` Cheppu em help kavali?' },
    { name: 'Hindi', code: 'hi-IN', re: /(\b(hindi|hindhi|hin)\b|హిందీ|హింది|हिंदी|हिन्दी|ஹிந்தி|இந்தி|ಹಿಂದಿ)/i, reply: '`भाषा हिंदी में बदल दी गई है।` बताइए, मैं आपकी क्या मदद कर सकता हूँ?' },
    { name: 'Tamil', code: 'ta-IN', re: /(\b(tamil|tamizh)\b|తమిళ్|తమిళం|तमिल|தமிழ்|ತಮಿಳು)/i, reply: '`மொழி தமிழுக்கு மாற்றப்பட்டது.` உங்களுக்கு எப்படி உதவலாம்?' },
    { name: 'Kannada', code: 'kn-IN', re: /(\b(kannada|kanada)\b|కన్నడ|कन्नड़|கன்னடம்|ಕನ್ನಡ)/i, reply: '`ಭಾಷೆ ಕನ್ನಡಕ್ಕೆ ಬದಲಾಗಿದೆ.` ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?' },
    { name: 'Malayalam', code: 'ml-IN', re: /(\b(malayalam)\b|మలయాళం|मलयालम|மலையாளம்|മലയാളം)/i, reply: '`ഭാഷ മലയാളത്തിലേക്ക് മാറ്റി.` ഞാൻ എങ്ങനെ സഹായിക്കാം?' },
    { name: 'Marathi', code: 'mr-IN', re: /(\b(marathi)\b|మరాఠీ|మరాఠి|मराठी)/i, reply: '`भाषा मराठीत बदलली आहे.` मी तुम्हाला कशी मदत करू शकतो?' },
    { name: 'Bengali', code: 'bn-IN', re: /(\b(bengali|bangla)\b|బెంగాలీ|बंगाली|বাংলা)/i, reply: '`ভাষা বাংলায় পরিবর্তন করা হয়েছে।` আমি আপনাকে কীভাবে সাহায্য করতে পারি?' },
    { name: 'Spanish', code: 'es-ES', re: /(\b(spanish|espanol)\b|స్పానిష్|स्पैनिश)/i, reply: '`Idioma cambiado a español.` ¿En qué puedo ayudarte?' },
    { name: 'French', code: 'fr-FR', re: /(\b(french|francais)\b|ఫ్రెంచ్|फ्रेंच)/i, reply: '`Langue changée en français.` Comment puis-je vous aider ?' },
    { name: 'German', code: 'de-DE', re: /(\b(german|deutsch)\b|జర్మన్|जर्मन)/i, reply: '`Sprache auf Deutsch umgestellt.` Wie kann ich helfen?' },
    { name: 'Japanese', code: 'ja-JP', re: /(\b(japanese)\b|జపనీస్|जापानी)/i, reply: '`言語を日本語に変更しました。` ご用件をどうぞ。' },
    { name: 'Korean', code: 'ko-KR', re: /(\b(korean)\b|కొరియన్|कोरियाई)/i, reply: '`언어가 한국어로 변경되었습니다.` 무엇을 도와드릴까요?' }
  ];

  function handlePriorityCommandsV6(rawText) {
    const clean = String(rawText || '').replace(/[?!.,'"]+$/g, '').trim();
    if (!clean) return false;

    // 1. Bulletproof Shield Mode Voice/Chat ON & OFF
    const hasShieldWord = /(\b(shield|sheild|shild|security\s*mode|safe\s*mode)\b|షీల్డ్|షిల్డ్|సీల్డ్|పీల్డ్|शील्ड|सुरक्षा\s*मोड)/i.test(clean);
    if (hasShieldWord) {
      const turnOff = /(\b(off|deactivate|disable|stop|close|aapey|teesesey|band)\b|ఆఫ్|ఆపెయ్|బంద్|बंद|ऑफ)/i.test(clean);
      const turnOn = /(\b(on|activate|enable|start|open|chey|pettu|chalu)\b|ఆన్|చెయ్|పెట్టు|चालू|ऑन)/i.test(clean);
      if (turnOff || turnOn) {
        const nextState = !turnOff;
        pushUserInput(clean);
        window.MAX_SHIELD?.setActive?.(nextState);
        const msg = nextState
          ? `# AI Shield Active\n\n\`AI Shield Mode is now ON.\` Live phishing link blocking and personal data scrubbing are armed.`
          : `# AI Shield Standby\n\n\`AI Shield Mode is now OFF.\` Standard assistant mode is active.`;
        window.MAX_UI?.addMessage?.('max', msg);
        window.MAX_VOICE?.speak?.(msg);
        return true;
      }
    

    // 3. Voice/Chat Wake-Up Mode Toggle
    if (/(\b(wake\s*up|wake\s*mode|hey\s*max\s*mode)\b|వేక్\s*మోడ్|వేక్\s*అప్|वेक\s*मोड)/i.test(clean)) {
      const off = /(\b(off|stop|disable)\b|ఆఫ్|बंद|ऑफ)/i.test(clean);
      const on = /(\b(on|start|enable|activate)\b|ఆన్|चालू|ऑन)/i.test(clean);
      if (off || on) {
        pushUserInput(clean);
        const enabled = window.MAX_UI?.toggleWakeWord?.(!off);
        const msg = enabled
          ? `\`"MAX" Wake Mode is ON.\` Say "Hey MAX" or "Eh MAX" anytime to activate me.`
          : `\`"MAX" Wake Mode is OFF.\``;
        window.MAX_UI?.addMessage?.('max', msg);
        window.MAX_VOICE?.speak?.(msg);
        return true;
      }
    }

    return false;
  } 
    

    // 2. Universal Cross-Language Switch
    const hasLangIntent = /(\b(change|switch|set|convert|talk|speak|reply|use|marpu|marchu|badlo|matladu|bolo|language|lang|lag|bhasha)\b|భాష|भाषा|లో\s*మాట్లాడు|में\s*बोलो)/i.test(clean);
    if (hasLangIntent && clean.length <= 70) {
      for (const item of LANG_MAP_V6) {
        if (item.re.test(clean)) {
          pushUserInput(clean);
          window.MAX_AI?.setLanguage?.(item.name, item.code);
          window.MAX_UI?.addMessage?.('max', item.reply);
          window.MAX_VOICE?.speak?.(item.reply, item.code);
          return true;
        }
      }
    }

    // 3. Voice/Chat Wake-Up Mode Toggle
    if (/\b(wake\s*up|wake\s*mode|hey\s*max\s*mode)\b/i.test(clean)) {
      const off = /\b(off|stop|disable)\b/i.test(clean);
      const on = /\b(on|start|enable|activate)\b/i.test(clean);
      if (off || on) {
        pushUserInput(clean);
        const enabled = window.MAX_UI?.toggleWakeWord?.(!off);
        const msg = enabled
          ? `\`"MAX" Wake Mode is ON.\` Say "Hey MAX" or "Eh MAX" anytime to activate me.`
          : `\`"MAX" Wake Mode is OFF.\``;
        window.MAX_UI?.addMessage?.('max', msg);
        window.MAX_VOICE?.speak?.(msg);
        return true;
      }
    }

    return false;
  }
  async function handleInput(rawText, source) {
    const raw = String(rawText || '').trim();
    if (!raw) return;

    const sanitized = window.MAX_SHIELD?.sanitizeInput(raw) || { cleanText: raw };
    let cleanText = sanitized.cleanText;
    if (!cleanText) return;
    const lower = cleanText.toLowerCase();
if (handlePriorityCommandsV6(cleanText)) return;

  const shieldCheck = window.MAX_SHIELD?.inspectInput?.(cleanText);
  if (shieldCheck?.blocked) {
    pushUserInput(cleanText);
    window.MAX_UI?.addMessage?.('alert', shieldCheck.warning);
    window.MAX_VOICE?.speak?.(shieldCheck.warning);
    return;
  }
  if (shieldCheck?.sanitizedText) {
    cleanText = shieldCheck.sanitizedText;
  }
  
    // Secret config commands
    const keyMatch = cleanText.match(/^set\s+key\s+(\S+)$/i);
    if (keyMatch) { window.MAX_AI?.setApiKey(keyMatch[1]); say('API key saved safely on this device.', 'max', 'en-IN'); return; }
    const backupMatch = cleanText.match(/^set\s+backup\s+(\S+)$/i);
    if (backupMatch) { const res = window.MAX_AI?.addBackupKey(backupMatch[1]); say(res?.message || 'Backup key handler unavailable.', res?.ok ? 'max' : 'alert', 'en-IN'); return; }
    if (lower === 'show keys') { say(window.MAX_AI?.getKeySummary?.() || 'No keys saved.', 'max', 'en-IN'); return; }
    if (lower === 'clear key') { window.MAX_AI?.clearApiKey(); say('Local API keys cleared. Global Cloud Proxy remains active.', 'max', 'en-IN'); return; }
    const modelMatch = cleanText.match(/^set\s+model\s+(\S+)$/i);
    if (modelMatch) { window.MAX_AI?.setModel(modelMatch[1]); say(`AI model updated to ${modelMatch[1]}.`, 'max', 'en-IN'); return; }
    if (lower === 'show model') { say(`Active AI model is ${window.MAX_AI?.getModel?.() || 'not set'}.`, 'max', 'en-IN'); return; }

    // Manual Cloud DB sync / Sync ID commands
    if (lower === 'save progress' || lower === 'sync database' || lower === 'sync now') {
      saveProgressToCloud(false);
      say('Progress synced to Cloudflare Database server.', 'max', 'en-IN');
      return;
    }
    const syncIdMatch = cleanText.match(/^set\s+sync\s+id\s+([a-zA-Z0-9_-]{2,32})$/i);
    if (syncIdMatch) {
      try { localStorage.setItem(SYNC_USER_KEY, syncIdMatch[1]); } catch (_) {}
      say(`Database profile switched to "${syncIdMatch[1]}". Loading saved progress.`, 'max', 'en-IN');
      restoreProgressOnBoot();
      return;
    }

    const pwMatch = cleanText.match(/^check\s+password\s+(.+)$/i);
    if (pwMatch) {
      pushUserInput('check password [HIDDEN]');
      const res = window.MAX_SHIELD.checkPasswordStrength(pwMatch[1]);
      const tipStr = res.tips.length ? ` Tips: ${res.tips.join(' ')}` : ' Great password hygiene.';
      say(`Offline password audit: ${res.rating}, entropy ${res.entropy} bits, estimated crack time ${res.crackTime}.${tipStr}`, 'max', 'en-IN');
      return;
    }

    const setPinMatch = cleanText.match(/^set\s+pin\s+(\d{4})(?:\s+(\d{4}))?$/i);
    if (setPinMatch) {
      pushUserInput('set pin ••••');
      const res = await window.MAX_AGE_POLICY?.setPin(setPinMatch[1], setPinMatch[2]);
      say(res?.message || 'Age policy module not loaded.', res?.ok ? 'max' : 'alert', 'en-IN');
      return;
    }

    const modePinMatch = cleanText.match(/^(child|teen|adult|standard)\s+mode(?:\s+(\d{4}))?$/i);
    if (modePinMatch) {
      const targetTier = modePinMatch[1].toLowerCase() === 'standard' ? 'adult' : modePinMatch[1].toLowerCase();
      pushUserInput(modePinMatch[2] ? `${targetTier} mode ••••` : `${targetTier} mode`);
      if (!window.MAX_AGE_POLICY) { say('Add age-policy.js to index.html to enable Age Policy tiers.', 'alert', 'en-IN'); return; }
      const res = await window.MAX_AGE_POLICY.setTier(targetTier, modePinMatch[2]);
      if (res.needsPin) {
        window.MAX_AGE_POLICY.verifyPinPrompt(`Enter PIN to switch to ${targetTier.toUpperCase()} mode.`, async (pin) => {
          const r = await window.MAX_AGE_POLICY.setTier(targetTier, pin);
          say(r.message, r.ok ? 'max' : 'alert', 'en-IN');
        });
        return;
      }
      say(res.message, res.ok ? 'max' : 'alert', 'en-IN');
      return;
    }

    const preScrub = window.MAX_SHIELD?.scrubPrivacy(cleanText) || { cleanText, scrubbedCount: 0 };
    pushUserInput(preScrub.scrubbedCount > 0 ? preScrub.cleanText : cleanText);

    // Emergency Lockdown / Panic Mode (strict command match so normal questions never wipe chats)
    if (
      /^(?:trigger\s+|activate\s+|enable\s+|start\s+)?(?:panic(?:\s+mode)?|emergency\s+lockdown|max\s+lockdown|lockdown(?:\s+now)?)$/i.test(lower) ||
      /లాక్.?డౌన్|लॉकडाउन/.test(cleanText)
    ) {
      savedMessages = [];
      window.MAX_AI?.clearHistory?.();
      saveProgressToCloud(false);
      window.MAX_SHIELD?.triggerLockdown();
      return;
    }

    // Hand Gestures voice/text toggle
    if (/\b(?:hand\s+)?gestures?\b/i.test(lower)) {
      if (/\b(?:off|stop|disable|close)\b/i.test(lower)) {
        window.MAX_GESTURES?.toggle?.(false);
        say('Hand gestures turned off.');
        return;
      }
      if (/\b(?:on|start|enable|open|turn\s+on)\b/i.test(lower)) {
        window.MAX_GESTURES?.toggle?.(true);
        say('Hand gestures activated.');
        return;
      }
    }

    if (/^(?:reset\s+(?:sir|title|name)|default\s+title)$/i.test(lower)) {
      const resetName = window.MAX_AI?.resetProTitle() || 'Sir';
      syncMoodButtonsUI();
      scheduleProgressSave();
      say(`Title reset to default. I will address you as ${resetName}.`);
      return;
    }

    const titleMatch =
      cleanText.match(/^(?:please\s+)?(?:call\s+me|address\s+me\s+as|set\s+(?:my\s+)?title(?:\s+to)?|change\s+(?:sir|title|name)\s+(?:to|as))\s+(.+)$/i) ||
      cleanText.match(/^(?:nannu|nanu)\s+(.+?)\s+(?:ani\s+piluvu|ani\s+pilavandi|ani\s+cheppu)$/i);
    if (titleMatch) {
      const newTitle = window.MAX_AI?.setProTitle(titleMatch[1]) || 'Sir';
      syncMoodButtonsUI();
      scheduleProgressSave();
      say(
        activeMood === 'professional'
          ? `Certainly. From now on, I will address you as ${newTitle}.`
          : `Saved "${newTitle}" for Professional Mode! Switch to Professional Mode whenever you want me to call you ${newTitle}.`
      );
      return;
    }

    if (lower.includes('age policy') || lower === 'current mode') {
      const tier = window.MAX_AGE_POLICY?.getTier?.() || 'adult';
      const locked = window.MAX_AGE_POLICY?.isShieldLocked?.() ? 'locked ON' : 'toggleable';
      say(`Active persona is ${activeMood.toUpperCase()}. Safety tier is ${tier.toUpperCase()}, AI Shield is ${locked}.`, 'max', 'en-IN');
      return;
    }
    if (lower === 'current language' || lower === 'show language' || lower === 'which language') {
      const lang = window.MAX_AI?.getLanguage?.() || { name: 'English', code: 'en-IN' };
      say(`Active language is ${lang.name} (${lang.code}).`, 'max', 'en-IN');
      return;
    }

    const mentionsShield =
      /\b(?:shield|sheild|shild|sealed|sheeld)\b/i.test(lower) ||
      /(?:షీల్డ్|శీల్డ్|షీల్|సీల్డ్|ఫీల్డ్|చీల్డ్|शील्ड|ஷீல்ட்|ಶೀಲ್ಡ್|ഷീൽഡ്)/.test(cleanText) ||
      /\b(?:yield|field)\s+(?:mode|on|off)\b/i.test(lower);
    const wantsOff = /\b(?:off|deactivate|disable|stop|band|close|aapey|aapu)\b|ఆఫ్|ఆపేయ్|ఆపు|ऑफ|बंद/i.test(cleanText);
    const wantsOn = /\b(?:on|activate|enable|start|launch|open|turn\s+on|chey|cheyi|cheyyi|pettu|pettandi|chalu)\b|ఆన్|చెయ్|చేయండి|పెట్టు|ऑन|चालू/i.test(cleanText);

    if (mentionsShield && wantsOff) {
      const ok = window.MAX_SHIELD?.setActive(false);
      if (ok) { scheduleProgressSave(); say(localizedShieldReply(false)); }
      return;
    }
    if (mentionsShield && (wantsOn || lower === 'shield' || lower === 'shield mode')) {
      window.MAX_SHIELD?.setActive(true);
      scheduleProgressSave();
      say(localizedShieldReply(true));
      return;
    }

    if (
      /\bpersonal\s+mode\b/i.test(lower) ||
      /^(?:switch|change)\s+to\s+personal$/i.test(lower) ||
      /పర్సనల్\s*మోడ్|पर्सनल\s*मोड/.test(cleanText)
    ) {
      switchMood('personal', true);
      return;
    }
    if (
      /\b(?:professional|pro)\s+mode\b/i.test(lower) ||
      /^(?:switch|change)\s+to\s+(?:professional|pro)$/i.test(lower) ||
      /ప్రొఫెషనల్\s*మోడ్|प्रोफेशनल\s*मोड/.test(cleanText)
    ) {
      switchMood('professional', true);
      return;
    }

    const targetLang = matchLanguageSwitch(cleanText);
    if (targetLang) {
      window.MAX_AI?.setLanguage(targetLang.name, targetLang.code);
      scheduleProgressSave();
      if (targetLang.greeting) {
        say(targetLang.greeting, 'max', targetLang.code);
      } else {
        const dynamicGreeting = await window.MAX_AI?.ask(
          `Greet the user in 1 short sentence in ${targetLang.name} confirming you now speak ${targetLang.name} and asking how you can help.`
        );
        say(dynamicGreeting || `Switched to ${targetLang.name}.`, 'max', targetLang.code);
      }
      return;
    }

    if (window.MAX_DOCS?.isDictating?.()) {
      const reply = window.MAX_DOCS.handleDictationInput(cleanText);
      if (reply) say(reply);
      return;
    }

    if (lower.includes('create a new document') || lower === 'new document' || lower === 'start dictation') {
      const msg = window.MAX_DOCS?.createDocument();
      say(msg || 'Add offline-docs.js to index.html to enable Assistive Docs.', msg ? 'max' : 'alert');
      return;
    }
    if (lower === 'open documents' || lower === 'open document' || lower === 'show document') {
      if (window.MAX_DOCS) { window.MAX_DOCS.open(); say('Opened offline document workspace.'); }
      else say('Add offline-docs.js to index.html first.', 'alert');
      return;
    }
    if (/(leave letter|medical note|shopping list|emergency contact card)/i.test(lower)) {
      const msg = window.MAX_DOCS?.startTemplate(lower);
      if (msg) { say(msg); return; }
    }

    if (quizState) {
      if (lower.includes('stop quiz') || lower === 'exit quiz') { quizState = null; say('Quiz ended.'); return; }
      const item = quizState.items[quizState.index];
      const pick = lower.match(/\b([abc])\b/)?.[1];
      const isRight = pick === item.answer || (item.keywords || []).some((kw) => lower.includes(kw));
      const feedback = isRight ? 'Correct answer!' : `Nice try! Correct option is ${item.answer.toUpperCase()}.`;
      pushChat('max', enforceProTitle(feedback));
      if (isRight) quizState.score += 1;
      quizState.index += 1;
      if (quizState.index < quizState.items.length) askCurrentQuizQuestion();
      else {
        const finalMsg = `Quiz Battle finished! Your score is ${quizState.score} out of ${quizState.items.length}.`;
        quizState = null;
        say(finalMsg);
      }
      return;
    }

    const urlFound = window.MAX_SHIELD?.extractUrl?.(cleanText);
    if (urlFound) {
      const scan = window.MAX_SHIELD.scanUrl(urlFound);
      const ageCheck = window.MAX_AGE_POLICY?.isUrlAllowed?.(urlFound, scan.score) || { allowed: scan.score < 70 };
      if (!scan.isSafe || !ageCheck.allowed) {
        const reasons = scan.reasons.length ? scan.reasons.join(', ') : ageCheck.reason;
        say(`Security alert! Risk score ${scan.score} out of 100 (${scan.level}). ${reasons}. Link blocked.`, 'alert');
      } else {
        say(`URL check passed! Risk score ${scan.score} out of 100 (${scan.level}). HTTPS looks clean.`);
      }
      return;
    }

    const deviceRes = checkOfflineDeviceAction(lower);
    if (deviceRes === '__ASYNC__') return;
    if (deviceRes) {
      if (deviceRes.startsWith('__ALERT__')) say(deviceRes.replace('__ALERT__', ''), 'alert');
      else say(deviceRes);
      return;
    }

    const calcReply = safeCalculate(cleanText);
    if (calcReply) { say(calcReply); return; }
    const unitReply = convertUnits(lower);
    if (unitReply) { say(unitReply); return; }

    if (lower.includes('start quiz') || lower.includes('quiz battle') || lower === 'quiz') {
      quizState = { items: getQuizBank().slice(0, 3), index: 0, score: 0 };
      askCurrentQuizQuestion();
      return;
    }
    if (lower.includes('flashcard') && !/\b(?:what|how|why|explain)\b/.test(lower)) {
      const cards = getFlashcards();
      const card = cards[flashcardIdx % cards.length];
      flashcardIdx += 1;
      say(`Flashcard: ${card}`);
      return;
    }

    const faqs = Array.isArray(window.MAX_COMMANDS?.faqs) ? window.MAX_COMMANDS.faqs : DEFAULT_FAQS;
    for (const faq of faqs) {
      const keys = faq.match || faq.keywords || [];
      if (keys.some((k) => lower.includes(String(k).toLowerCase()))) {
        if (faq.reply || faq.answer) { say(faq.reply || faq.answer); return; }
      }
    }

    if (preScrub.scrubbedCount > 0) {
      pushChat('alert', enforceProTitle(`AI Shield redacted ${preScrub.scrubbedCount} sensitive phone/ID value(s) before calling AI.`));
    }

    window.MAX_UI?.addThinkingIndicator?.();
    const aiReply = await window.MAX_AI?.ask(preScrub.cleanText);
    window.MAX_UI?.removeThinkingIndicator?.();
    say(aiReply || window.MAX_FALLBACK?.getReply(preScrub.cleanText, 'network_error'));
    void source;
  }

  window.MAX_SEND = async function (rawText, source = 'text') {
    const text = String(rawText || '').trim();
    if (!text) return;

    const input = document.getElementById('manual-input');
    if (input) input.value = '';
    document.getElementById('max-live-voice-hud')?.classList.add('hidden');

    try {
      window.MAX_UI?.addMessage?.('user', text);
    } catch (error) {
      window.MAX_UI?.addAuditLog?.(`Could not render user message: ${error?.message || error}`, 'danger');
    }

    dispatchingInput += 1;
    try {
      await handleInput(text, source);
    } catch (error) {
      window.MAX_UI?.removeThinkingIndicator?.();
      window.MAX_UI?.addAuditLog?.(`Input processing failed: ${error?.message || error}`, 'danger');
      try {
        const reply = await window.MAX_AI?.ask?.(text);
        window.MAX_UI?.addMessage?.('max', reply || 'I could not complete that request. Please try again.');
      } catch (fallbackError) {
        window.MAX_UI?.addAuditLog?.(`AI fallback failed: ${fallbackError?.message || fallbackError}`, 'danger');
        window.MAX_UI?.addMessage?.('max', 'I could not reach the assistant service. Please try again.');
      }
    } finally {
      dispatchingInput = Math.max(0, dispatchingInput - 1);
    }
  };

  window.MAX_UI?.setInputHandler?.(async (text, source) => {
    dispatchingInput += 1;
    try {
      await handleInput(text, source);
    } finally {
      dispatchingInput = Math.max(0, dispatchingInput - 1);
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    setupDualMoodUI();
    injectLanguagePicker();

    const savedLang = window.MAX_AI?.getLanguage?.();
    if (savedLang?.code) {
      window.MAX_VOICE_IN?.setLang?.(savedLang.code);
    }

    const micBtn = document.getElementById('mic-btn');
    const shieldBtn = document.getElementById('shield-toggle');
    const sendBtn = document.getElementById('send-btn');
    const inputEl = document.getElementById('manual-input');

    const orbTarget = document.querySelector('#orb-canvas, .orb-core, .orb-stage');
    if (orbTarget && orbTarget !== micBtn) {
      orbTarget.style.cursor = 'pointer';
      orbTarget.addEventListener('click', () => window.MAX_VOICE_IN?.toggle());
    }

    shieldBtn?.addEventListener('click', () => {
      window.MAX_SHIELD?.setActive(!window.MAX_SHIELD.isActive);
      scheduleProgressSave();
    });

    document.querySelectorAll('button').forEach((btn) => {
      if (btn.textContent.trim().toLowerCase() === 'clear') {
        btn.addEventListener('click', () => {
          savedMessages = [];
          window.MAX_AI?.clearHistory?.();
          saveProgressToCloud(false);
        });
      }
    });

    const submitText = () => {
      const val = inputEl?.value.trim();
      if (!val) return;
      window.MAX_SEND?.(val, 'text');
    };

    sendBtn?.addEventListener('click', submitText);
    inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitText();
      }
    });

    // Save automatically to Cloudflare Database right when user clicks "X" or switches app on phone!
    window.addEventListener('pagehide', () => saveProgressToCloud(true));
    window.addEventListener('beforeunload', () => saveProgressToCloud(true));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveProgressToCloud(true);
    });

    window.MAX_VOICE_IN?.onCommand((transcript, source) => window.MAX_SEND?.(transcript, source || 'voice'));

    // Restore previous progress from Local Cache + Cloudflare Database Server
    restoreProgressOnBoot();

    window.MAX_UI?.addAuditLog(
      `M.A.X. v3.0 Mobile-HD Voice + Cloud DB Sync ready (${activeMood.toUpperCase()}).`,
      'safe'
    );
  });
})();