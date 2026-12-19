/* M.A.X. v3.0 — Global Zero-Setup Multilingual AI Brain (Vision Image Upload + Dual Modes + Cloud DB Memory) */

(function () {
  'use strict';

  const GLOBAL_PROXY_URL = 'https://max-ai-proxy.purnasekhar948.workers.dev';

  const PRIMARY_KEY_STORAGE = 'MAX_GEMINI_API_KEY';
  const BACKUP_KEYS_STORAGE = 'MAX_BACKUP_API_KEYS';
  const MODEL_STORAGE = 'MAX_GEMINI_MODEL';
  const LANG_NAME_STORAGE = 'MAX_LANG_NAME';
  const LANG_CODE_STORAGE = 'MAX_LANG_CODE';
  const PRO_TITLE_STORAGE = 'MAX_PRO_TITLE';
  const MAX_HISTORY_TURNS = 4;
  const CACHE_TTL_MS = 10 * 60 * 1000;

  const GROQ_FREE_MODELS = [
    'openai/gpt-oss-20b',
    'qwen/qwen3.8-27b',
    'openai/gpt-oss-120b'
  ];

  let history = [];
  let inFlight = false;
  let replyCache = new Map();

  function safeGet(key) {
    try { return localStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  function safeSet(key, val) {
    try { localStorage.setItem(key, val); return true; } catch (_) { return false; }
  }

  function isProxyConfigured() {
    return /^https:\/\/.+/i.test(GLOBAL_PROXY_URL) && !GLOBAL_PROXY_URL.includes('PASTE_YOUR');
  }

  function getProxyUrl() {
    return isProxyConfigured() ? GLOBAL_PROXY_URL.replace(/\/+$/, '') : '';
  }

  function getProTitle() {
    const saved = safeGet(PRO_TITLE_STORAGE).trim();
    return saved || 'Sir';
  }

  function setProTitle(rawTitle) {
    const clean = String(rawTitle || '')
      .replace(/[^a-zA-Z0-9\u0900-\u0D7F\s.'-]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 20);
    const finalTitle = clean || 'Sir';
    safeSet(PRO_TITLE_STORAGE, finalTitle);
    history = [];
    replyCache.clear();
    const btn = document.getElementById('max-pro-title-btn');
    if (btn) btn.textContent = `✎ ${finalTitle}`;
    window.MAX_UI?.addAuditLog(`Professional honorific set to "${finalTitle}".`, 'safe');
    return finalTitle;
  }

  function resetProTitle() {
    return setProTitle('Sir');
  }

  function getLanguage() {
    return {
      name: safeGet(LANG_NAME_STORAGE) || 'English',
      code: safeGet(LANG_CODE_STORAGE) || 'en-IN'
    };
  }

  function setLanguage(name, code) {
    const cleanName = String(name || 'English').trim();
    const cleanCode = String(code || 'en-IN').trim();
    safeSet(LANG_NAME_STORAGE, cleanName);
    safeSet(LANG_CODE_STORAGE, cleanCode);
    history = [];
    replyCache.clear();
    window.MAX_VOICE_IN?.setLang?.(cleanCode);
    const picker = document.getElementById('max-lang-picker');
    if (picker) {
      const opt = Array.from(picker.options).find(
        (o) => o.dataset.name?.toLowerCase() === cleanName.toLowerCase()
      );
      if (opt) picker.value = opt.value;
    }
    window.MAX_UI?.addAuditLog(`Language switched to ${cleanName} (${cleanCode}).`, 'safe');
    return { name: cleanName, code: cleanCode };
  }

  function detectProvider(apiKey) {
    const k = String(apiKey || '').trim();
    if (/^gsk_/i.test(k)) return 'groq';
    if (/^sk-or-/i.test(k)) return 'openrouter';
    if (/^nvapi-/i.test(k)) return 'nvidia_unsupported';
    return 'gemini';
  }

  function getBackupKeys() {
    try {
      const parsed = JSON.parse(safeGet(BACKUP_KEYS_STORAGE) || '[]');
      return Array.isArray(parsed) ? parsed.filter((k) => typeof k === 'string' && k.trim()) : [];
    } catch (_) {
      return [];
    }
  }

  function getAllLocalKeys() {
    const primary = safeGet(PRIMARY_KEY_STORAGE).trim();
    const list = [];
    if (primary) list.push(primary);
    for (const b of getBackupKeys()) {
      if (b && !list.includes(b)) list.push(b);
    }
    return list;
  }

  function hasKey() {
    return isProxyConfigured() || getAllLocalKeys().length > 0;
  }

  function setApiKey(key) {
    const clean = String(key || '').trim();
    if (!clean) return false;
    const provider = detectProvider(clean);
    if (provider === 'nvidia_unsupported') {
      window.MAX_UI?.addAuditLog('NVIDIA nvapi- keys are blocked by browser CORS.', 'danger');
      return false;
    }
    safeSet(PRIMARY_KEY_STORAGE, clean);
    window.MAX_UI?.addAuditLog(`Local fallback key saved (${provider.toUpperCase()}).`, 'safe');
    return true;
  }

  function addBackupKey(key) {
    const clean = String(key || '').trim();
    if (!clean) return { ok: false, message: 'Provide a valid backup API key.' };
    const provider = detectProvider(clean);
    if (provider === 'nvidia_unsupported') {
      return { ok: false, message: 'NVIDIA nvapi- keys are blocked by browser CORS.' };
    }
    const backups = getBackupKeys();
    if (!backups.includes(clean)) {
      backups.push(clean);
      safeSet(BACKUP_KEYS_STORAGE, JSON.stringify(backups));
    }
    return { ok: true, message: `Backup key saved (${provider.toUpperCase()}).` };
  }

  function clearApiKey() {
    try {
      localStorage.removeItem(PRIMARY_KEY_STORAGE);
      localStorage.removeItem(BACKUP_KEYS_STORAGE);
      localStorage.removeItem(MODEL_STORAGE);
    } catch (_) {}
    replyCache.clear();
    window.MAX_UI?.addAuditLog('Local browser keys cleared. Global Cloud Proxy remains active.', 'safe');
  }

  function getModel() {
    return safeGet(MODEL_STORAGE).trim() || (isProxyConfigured() ? 'M.A.X. Global Auto-Cloud' : GROQ_FREE_MODELS[0]);
  }

  function setModel(modelName) {
    const clean = String(modelName || '').trim();
    if (!clean) return false;
    safeSet(MODEL_STORAGE, clean);
    return true;
  }

  function getKeySummary() {
    const lang = getLanguage();
    const mood = window.MAX_UI?.getActiveMood?.() || 'personal';
    const parts = [
      `Mode: ${mood.toUpperCase()}${mood === 'professional' ? ` (${getProTitle()})` : ''}`,
      `Language: ${lang.name} (${lang.code})`
    ];
    if (isProxyConfigured()) parts.push('Global Auto-Proxy + Vision + Cloud DB: ACTIVE');
    getAllLocalKeys().forEach((k, idx) => {
      parts.push(`Local #${idx + 1}: ${detectProvider(k).toUpperCase()}`);
    });
    return parts.join(' | ');
  }

  function clearHistory() {
    history = [];
    replyCache.clear();
  }

  function getHistory() {
    return history.slice(-MAX_HISTORY_TURNS * 2);
  }

  function setHistory(saved) {
    if (Array.isArray(saved)) {
      history = saved
        .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string')
        .slice(-MAX_HISTORY_TURNS * 2);
    }
  }

  function cleanSpokenOutput(raw) {
    return String(raw || '')
      .replace(/<think>[\s\S]*?<\/think>/gi, ' ')
      .replace(/```[a-zA-Z]*\n?/g, ' ')
      .replace(/```/g, ' ')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/^\s*#{1,6}\s+/gm, '')
      .replace(/`/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function buildSystemInstruction() {
    const mood = window.MAX_UI?.getActiveMood?.() || 'personal';
    const ageRule = window.MAX_AGE_POLICY?.getPromptRule?.() || '';
    const lang = getLanguage();
    const proTitle = getProTitle();

    let personaRule = '';
    if (mood === 'professional') {
      personaRule = [
        'MODE: PROFESSIONAL MODE (Crystal-Clear Executive Assistant).',
        'Speak with absolute clarity, precision, and polish. Use simple, crystal-clear vocabulary and well-structured short sentences so every single word is easy to hear and understand when spoken aloud.',
        'Avoid slang, filler words, or robotic phrasing.',
        `MANDATORY ENDING RULE: You MUST end EVERY SINGLE response respectfully with ", ${proTitle}." (or ", ${proTitle}?" if ending with a question). Never omit "${proTitle}" at the end.`
      ].join(' ');
    } else {
      personaRule = [
        'MODE: PERSONAL MODE (All-Rounder Friendly Companion).',
        'Talk like a warm, helpful, smart best friend across all topics—studies, coding, daily life, advice, and casual chat. Keep replies friendly, upbeat, clear, and easy to follow.'
      ].join(' ');
    }

    let langRule = '';
    if (lang.name.toLowerCase() === 'tenglish') {
      langRule = 'STRICT LANGUAGE LOCK: Reply ONLY in natural conversational Tenglish (Telugu written in English letters mixed with simple English).';
    } else if (lang.name.toLowerCase() !== 'english') {
      langRule = `STRICT LANGUAGE LOCK: Reply 100% in ${lang.name} ONLY using its natural native script so Text-to-Speech pronounces it properly. Do NOT switch to English (except programming code syntax when code is explicitly asked, and keep the honorific "${proTitle}" at the end in Professional Mode).`;
    } else {
      langRule = 'Reply in clear English. If the user writes in Telugu, Hindi, Tenglish, or any other language, reply naturally in that same language.';
    }

    return [
      `You are ${window.MAX_CONFIG?.assistantName || 'M.A.X.'}, a voice-first AI assistant with built-in AI Shield Mode (URL phishing scanner & privacy scrubber), Personal Mode, Professional Mode, Hand Gestures, Image Vision, Offline Docs, Quiz Battle, and World Language support.`,
      'If a short voice input looks garbled or unclear (e.g., 2 random words from speech recognition), do NOT guess random websites; politely ask the user to repeat clearly in 1 short sentence.',
      personaRule,
      langRule,
      ageRule,
      'Reply in 2 to 3 crisp plain spoken sentences without markdown formatting so Text-to-Speech reads cleanly.'
    ]
      .filter(Boolean)
      .join(' ');
  }

  async function callGlobalProxy(userText, imageDataUrl) {
    const userContent = imageDataUrl
      ? [
          { type: 'text', text: userText },
          { type: 'image_url', image_url: { url: imageDataUrl } }
        ]
      : userText;

    const messages = [
      { role: 'system', content: buildSystemInstruction() },
      ...history.map((h) => ({ role: h.role, content: h.text })),
      { role: 'user', content: userContent }
    ];

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const res = await fetch(GLOBAL_PROXY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ messages })
      });
      clearTimeout(timeoutId);

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, status: res.status, error: data.error || `HTTP ${res.status}` };
      }

      const text = cleanSpokenOutput(data.text);
      if (!text) return { ok: false, status: 500, error: 'Empty cloud reply' };
      return { ok: true, text, usedModel: data.model || 'auto', keySlot: data.keySlot || 1 };
    } catch (err) {
      clearTimeout(timeoutId);
      const msg = err?.name === 'AbortError' ? 'Timeout (25s)' : err?.message || 'Proxy unreachable';
      return { ok: false, status: 0, error: msg };
    }
  }

  async function callDirectGroq(apiKey, userText, imageDataUrl) {
    const userContent = imageDataUrl
      ? [
          { type: 'text', text: userText },
          { type: 'image_url', image_url: { url: imageDataUrl } }
        ]
      : userText;

    const messages = [
      { role: 'system', content: buildSystemInstruction() },
      ...history.map((h) => ({ role: h.role, content: h.text })),
      { role: 'user', content: userContent }
    ];

    const models = imageDataUrl ? ['qwen/qwen3.8-27b'] : GROQ_FREE_MODELS;
    for (const model of models) {
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`
          },
          body: JSON.stringify({ model, messages, temperature: 0.65, max_tokens: 1024 })
        });
        if (!res.ok) continue;
        const data = await res.json();
        const text = cleanSpokenOutput(data?.choices?.[0]?.message?.content || '');
        if (text) return { ok: true, text, usedModel: data?.model || model };
      } catch (_) {}
    }
    return { ok: false, status: 429, error: 'Local key exhausted' };
  }

  async function ask(userText) {
    const cleanText = String(userText || '').trim();
    if (!cleanText) return '';

    if (!navigator.onLine) {
      return window.MAX_FALLBACK?.getReply(cleanText, 'offline') || 'You are offline.';
    }

    if (!hasKey()) {
      return window.MAX_FALLBACK?.getReply(cleanText, 'no_key') || 'Configure Global Proxy URL or API key.';
    }

    const mood = window.MAX_UI?.getActiveMood?.() || 'personal';
    const lang = getLanguage();
    const titlePart = mood === 'professional' ? `::${getProTitle()}` : '';
    const cacheKey = `${lang.code}::${mood}${titlePart}::${cleanText.toLowerCase()}`;

    if (inFlight) {
      return mood === 'professional'
        ? `Please wait two seconds while I complete your previous request, ${getProTitle()}.`
        : 'Previous question ki reply vasthundhi bro — 2 seconds aagandi.';
    }

    // Grab any attached image ONLY after confirming AI is free
    const pendingImg = window.MAX_UI?.consumePendingImage?.() || '';

    if (!pendingImg) {
      const cached = replyCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        window.MAX_UI?.addAuditLog('Instant local cache hit (0 API quota used).', 'safe');
        return cached.text;
      }
    }

    inFlight = true;
    const orbLabel = document.getElementById('orb-label');
    const prevLabel = orbLabel ? orbLabel.textContent : '';
    if (orbLabel) orbLabel.textContent = pendingImg ? 'ANALYZING IMAGE...' : 'THINKING...';
    window.MAX_UI?.setState?.('thinking');

    let lastStatus = 0;

    try {
      if (isProxyConfigured()) {
        const res = await callGlobalProxy(cleanText, pendingImg);
        if (res.ok) {
          history.push({ role: 'user', text: pendingImg ? `[Image] ${cleanText}` : cleanText });
          history.push({ role: 'assistant', text: res.text });
          while (history.length > MAX_HISTORY_TURNS * 2) history.splice(0, 2);

          if (!pendingImg) {
            replyCache.set(cacheKey, { text: res.text, ts: Date.now() });
            if (replyCache.size > 40) replyCache.delete(replyCache.keys().next().value);
          }

          window.MAX_UI?.addAuditLog(
            `AI OK: M.A.X. Cloud (${res.usedModel}) [${mood.toUpperCase()} | ${lang.name} | Slot #${res.keySlot}]`,
            'safe'
          );
          return res.text;
        }
        lastStatus = res.status;
        window.MAX_UI?.addAuditLog(`Cloud Proxy warning: ${res.error}`, 'warn');
      }

      const localGroqKeys = getAllLocalKeys().filter((k) => detectProvider(k) === 'groq');
      for (const k of localGroqKeys) {
        const res = await callDirectGroq(k, cleanText, pendingImg);
        if (res.ok) {
          history.push({ role: 'user', text: cleanText });
          history.push({ role: 'assistant', text: res.text });
          while (history.length > MAX_HISTORY_TURNS * 2) history.splice(0, 2);
          return res.text;
        }
      }

      if (lastStatus === 429) return window.MAX_FALLBACK?.getReply(cleanText, 'rate_limit');
      return window.MAX_FALLBACK?.getReply(cleanText, 'network_error');
    } finally {
      inFlight = false;
      if (orbLabel && /THINKING|ANALYZING/.test(orbLabel.textContent)) {
        orbLabel.textContent = prevLabel || 'READY';
      }
      if (!window.MAX_VOICE?.isSpeaking?.() && !window.MAX_VOICE_IN?.isActive?.()) {
        window.MAX_UI?.setState?.(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
      }
    }
  }

  window.MAX_AI = {
    hasKey,
    getProxyUrl,
    setApiKey,
    addBackupKey,
    clearApiKey,
    getModel,
    setModel,
    getLanguage,
    setLanguage,
    getProTitle,
    setProTitle,
    resetProTitle,
    getKeySummary,
    clearHistory,
    getHistory,
    setHistory,
    ask
  };
})();