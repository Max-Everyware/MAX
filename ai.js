/* M.A.X. v2.0 — Global Zero-Setup AI Brain (Cloudflare Auto-Proxy + Local Key Backup + Cache) */

(function () {
  'use strict';

  // Your live Cloudflare Worker URL (Safe to push to GitHub — zero keys here!)
  const GLOBAL_PROXY_URL = 'https://max-ai-proxy.purnasekhar948.workers.dev';

  const PRIMARY_KEY_STORAGE = 'MAX_GEMINI_API_KEY';
  const BACKUP_KEYS_STORAGE = 'MAX_BACKUP_API_KEYS';
  const MODEL_STORAGE = 'MAX_GEMINI_MODEL';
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

  const DEFAULT_PERSONAS = {
    study: 'You are a smart general-purpose AI assistant and study tutor. Answer clearly in simple English (or light Tenglish if the user uses Tenglish).',
    bro: 'You are a sharp, friendly personal AI assistant like an upgraded Siri. Reply naturally in conversational English or Tenglish.',
    stage: 'You are presenting live on stage. Sound sharp, confident, and futuristic in 1 to 3 crisp sentences.'
  };

  function safeGet(key) {
    try { return localStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  function safeSet(key, val) {
    try { localStorage.setItem(key, val); return true; } catch (_) { return false; }
  }

  function isProxyConfigured() {
    return /^https:\/\/.+/i.test(GLOBAL_PROXY_URL) && !GLOBAL_PROXY_URL.includes('PASTE_YOUR');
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
    const parts = [];
    if (isProxyConfigured()) parts.push('Global Auto-Proxy: ACTIVE (Zero Setup)');
    const localKeys = getAllLocalKeys();
    localKeys.forEach((k, idx) => {
      parts.push(`Local #${idx + 1}: ${detectProvider(k).toUpperCase()}`);
    });
    return parts.length ? parts.join(' | ') : 'No AI backend configured yet.';
  }

  function clearHistory() {
    history = [];
    replyCache.clear();
  }

  function cleanSpokenOutput(raw) {
    return String(raw || '')
      .replace(/<think>[\s\S]*?<\/think>/gi, ' ')
      .replace(/[*#_`~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function buildSystemInstruction() {
    const mood = window.MAX_UI?.getActiveMood?.() || 'study';
    const customPersona = window.MAX_CONFIG?.personas?.[mood];
    const persona = customPersona || DEFAULT_PERSONAS[mood] || DEFAULT_PERSONAS.study;
    const ageRule = window.MAX_AGE_POLICY?.getPromptRule?.() || '';

    return [
      `You are ${window.MAX_CONFIG?.assistantName || 'M.A.X.'}, a general-purpose voice AI assistant. Answer any global or local question directly and accurately.`,
      persona,
      ageRule,
      'Reply in 2 to 3 crisp plain spoken sentences with zero markdown symbols (*, #, `) for Text-to-Speech.'
    ]
      .filter(Boolean)
      .join(' ');
  }

  /* Primary Path: Zero-Setup Global Cloudflare Worker */
  async function callGlobalProxy(userText) {
    const messages = [
      { role: 'system', content: buildSystemInstruction() },
      ...history.map((h) => ({ role: h.role, content: h.text })),
      { role: 'user', content: userText }
    ];

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 22000);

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
      const msg = err?.name === 'AbortError' ? 'Timeout (22s)' : err?.message || 'Proxy unreachable';
      return { ok: false, status: 0, error: msg };
    }
  }

  /* Secondary Fallback: Direct Local Groq Key (if user saved one) */
  async function callDirectGroq(apiKey, userText) {
    const messages = [
      { role: 'system', content: buildSystemInstruction() },
      ...history.map((h) => ({ role: h.role, content: h.text })),
      { role: 'user', content: userText }
    ];

    for (const model of GROQ_FREE_MODELS) {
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

    const mood = window.MAX_UI?.getActiveMood?.() || 'study';
    const cacheKey = `${mood}::${cleanText.toLowerCase()}`;
    const cached = replyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      window.MAX_UI?.addAuditLog('Instant local cache hit (0 API quota used).', 'safe');
      return cached.text;
    }

    if (inFlight) {
      return 'Previous question ki reply vasthundhi bro — 2 seconds aagandi.';
    }

    inFlight = true;
    const orbLabel = document.getElementById('orb-label');
    const prevLabel = orbLabel ? orbLabel.textContent : '';
    if (orbLabel) orbLabel.textContent = 'THINKING...';

    let lastStatus = 0;

    try {
      // 1. Always try Global Cloudflare Proxy first (works automatically on ANY device worldwide!)
      if (isProxyConfigured()) {
        const res = await callGlobalProxy(cleanText);
        if (res.ok) {
          history.push({ role: 'user', text: cleanText });
          history.push({ role: 'assistant', text: res.text });
          while (history.length > MAX_HISTORY_TURNS * 2) history.splice(0, 2);

          replyCache.set(cacheKey, { text: res.text, ts: Date.now() });
          if (replyCache.size > 40) replyCache.delete(replyCache.keys().next().value);

          window.MAX_UI?.addAuditLog(`AI OK: M.A.X. Cloud (${res.usedModel}) [Slot #${res.keySlot}]`, 'safe');
          return res.text;
        }
        lastStatus = res.status;
        window.MAX_UI?.addAuditLog(`Cloud Proxy warning: ${res.error}`, 'warn');
      }

      // 2. Fallback to any locally saved Groq keys
      const localGroqKeys = getAllLocalKeys().filter((k) => detectProvider(k) === 'groq');
      for (const k of localGroqKeys) {
        const res = await callDirectGroq(k, cleanText);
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
      if (orbLabel && orbLabel.textContent === 'THINKING...') {
        orbLabel.textContent = prevLabel || 'SYSTEM READY';
      }
    }
  }

  window.MAX_AI = {
    hasKey,
    setApiKey,
    addBackupKey,
    clearApiKey,
    getModel,
    setModel,
    getKeySummary,
    clearHistory,
    ask
  };
})();