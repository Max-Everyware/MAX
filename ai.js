/* M.A.X. v2.0 — Rate-Limit-Proof Multi-Provider AI Brain (Groq 3-Model Rotation + Failover + Cache) */

(function () {
  'use strict';

  const PRIMARY_KEY_STORAGE = 'MAX_GEMINI_API_KEY';
  const BACKUP_KEYS_STORAGE = 'MAX_BACKUP_API_KEYS';
  const MODEL_STORAGE = 'MAX_GEMINI_MODEL';
  const MAX_HISTORY_TURNS = 4; // Keeps TPM low so rate limits don't trip
  const CACHE_TTL_MS = 10 * 60 * 1000; // 10 min cache for repeated demo prompts

  const GROQ_FREE_MODELS = [
    'openai/gpt-oss-20b',
    'qwen/qwen3.8-27b',
    'openai/gpt-oss-120b'
  ];

  let history = [];
  let inFlight = false;
  let cooldownMap = new Map(); // key:model -> timestamp until which it's cooling down
  let replyCache = new Map();  // normalized prompt + mood -> { text, ts }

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

  function detectProvider(apiKey) {
    const k = String(apiKey || '').trim();
    if (/^gsk_/i.test(k)) return 'groq';
    if (/^sk-or-/i.test(k)) return 'openrouter';
    if (/^nvapi-/i.test(k)) return 'nvidia_unsupported';
    if (/^AIza/i.test(k)) return 'gemini';
    return 'gemini';
  }

  function defaultModelFor(provider) {
    if (provider === 'groq') return GROQ_FREE_MODELS[0];
    if (provider === 'openrouter') return 'openrouter/free';
    return window.MAX_CONFIG?.model || 'gemini-flash-latest';
  }

  function getBackupKeys() {
    try {
      const parsed = JSON.parse(safeGet(BACKUP_KEYS_STORAGE) || '[]');
      return Array.isArray(parsed) ? parsed.filter((k) => typeof k === 'string' && k.trim()) : [];
    } catch (_) {
      return [];
    }
  }

  function getAllKeys() {
    const primary = safeGet(PRIMARY_KEY_STORAGE).trim();
    const backups = getBackupKeys();
    const list = [];
    if (primary) list.push(primary);
    for (const b of backups) {
      if (b && !list.includes(b)) list.push(b);
    }
    return list;
  }

  function hasKey() {
    return getAllKeys().length > 0;
  }

  function setApiKey(key) {
    const clean = String(key || '').trim();
    if (!clean) return false;
    const provider = detectProvider(clean);
    if (provider === 'nvidia_unsupported') {
      window.MAX_UI?.addAuditLog('NVIDIA nvapi- keys are blocked by browser CORS. Use Groq (gsk_) or OpenRouter (sk-or-).', 'danger');
      return false;
    }
    safeSet(PRIMARY_KEY_STORAGE, clean);
    try { localStorage.removeItem(MODEL_STORAGE); } catch (_) {}
    cooldownMap.clear();
    window.MAX_UI?.addAuditLog(`Primary AI key saved (${provider.toUpperCase()} — ${defaultModelFor(provider)}).`, 'safe');
    return true;
  }

  function addBackupKey(key) {
    const clean = String(key || '').trim();
    if (!clean) return { ok: false, message: 'Provide a valid backup API key.' };
    const provider = detectProvider(clean);
    if (provider === 'nvidia_unsupported') {
      return { ok: false, message: 'NVIDIA nvapi- keys are blocked by browser CORS. Use Groq (gsk_), OpenRouter (sk-or-), or Gemini (AIza).' };
    }
    const backups = getBackupKeys();
    if (!backups.includes(clean)) {
      backups.push(clean);
      safeSet(BACKUP_KEYS_STORAGE, JSON.stringify(backups));
    }
    cooldownMap.clear();
    window.MAX_UI?.addAuditLog(`Added ${provider.toUpperCase()} backup key (#${backups.length}).`, 'safe');
    return { ok: true, message: `Backup key saved (${provider.toUpperCase()}). Total active keys: ${getAllKeys().length}.` };
  }

  function clearApiKey() {
    try {
      localStorage.removeItem(PRIMARY_KEY_STORAGE);
      localStorage.removeItem(BACKUP_KEYS_STORAGE);
      localStorage.removeItem(MODEL_STORAGE);
    } catch (_) {}
    cooldownMap.clear();
    replyCache.clear();
    window.MAX_UI?.addAuditLog('All saved AI keys cleared from local storage.', 'warn');
  }

  function getModel() {
    const override = safeGet(MODEL_STORAGE).trim();
    if (override) return override;
    const primary = safeGet(PRIMARY_KEY_STORAGE).trim();
    return defaultModelFor(detectProvider(primary));
  }

  function setModel(modelName) {
    const clean = String(modelName || '').trim().replace(/^models\//i, '');
    if (!clean) return false;
    safeSet(MODEL_STORAGE, clean);
    cooldownMap.clear();
    window.MAX_UI?.addAuditLog(`AI model override set to ${clean}.`, 'safe');
    return true;
  }

  function getKeySummary() {
    const keys = getAllKeys();
    if (!keys.length) return 'No API keys configured yet.';
    return keys
      .map((k, idx) => `${idx === 0 ? 'Primary' : `Backup ${idx}`}: ${detectProvider(k).toUpperCase()} (${k.slice(0, 6)}...)`)
      .join(' | ');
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

  function isCoolingDown(slotId) {
    const until = cooldownMap.get(slotId) || 0;
    return Date.now() < until;
  }

  function markCooldown(slotId, seconds) {
    const secs = Math.max(15, Math.min(300, Number(seconds) || 65));
    cooldownMap.set(slotId, Date.now() + secs * 1000);
  }

  /* ---- OpenAI-Compatible Call (Groq & OpenRouter) ---- */
  async function callOpenAICompat(provider, apiKey, model, userText) {
    const url =
      provider === 'groq'
        ? 'https://api.groq.com/openai/v1/chat/completions'
        : 'https://openrouter.ai/api/v1/chat/completions';

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    };

    if (provider === 'openrouter') {
      headers['HTTP-Referer'] = window.location.origin || 'https://max-everyware.github.io';
      headers['X-Title'] = 'M.A.X. Voice Assistant';
    }

    const messages = [
      { role: 'system', content: buildSystemInstruction() },
      ...history.map((h) => ({ role: h.role, content: h.text })),
      { role: 'user', content: userText }
    ];

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 18000);

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.65,
          max_tokens: 1024
        })
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        const retryAfter = parseInt(res.headers.get('retry-after') || '0', 10) || 65;
        let detail = `HTTP ${res.status}`;
        try {
          const j = await res.json();
          if (j?.error?.message) detail = `${res.status}: ${j.error.message.slice(0, 85)}`;
        } catch (_) {}
        return { ok: false, status: res.status, retryAfter, error: detail };
      }

      const data = await res.json();
      const raw = data?.choices?.[0]?.message?.content || '';
      const text = cleanSpokenOutput(raw);
      if (!text) return { ok: false, status: 500, retryAfter: 30, error: 'Empty model reply' };
      return { ok: true, text, usedModel: data?.model || model };
    } catch (err) {
      clearTimeout(timeoutId);
      const msg = err?.name === 'AbortError' ? 'Timeout (18s)' : err?.message || 'Network error';
      return { ok: false, status: 0, retryAfter: 20, error: msg };
    }
  }

  /* ---- Single-Shot Gemini Call (No hidden retries that burn quota) ---- */
  async function callGemini(apiKey, model, userText) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const contents = [
      ...history.map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.text }] })),
      { role: 'user', parts: [{ text: userText }] }
    ];

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildSystemInstruction() }] },
          contents,
          generationConfig: { temperature: 0.65, maxOutputTokens: 1024 }
        })
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const j = await res.json();
          if (j?.error?.message) detail = `${res.status}: ${j.error.message.slice(0, 95)}`;
        } catch (_) {}
        const isZeroLimit = /limit:\s*0/i.test(detail);
        return { ok: false, status: res.status, retryAfter: isZeroLimit ? 300 : 65, error: detail };
      }

      const data = await res.json();
      const cand = data?.candidates?.[0];
      const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
      const raw = parts.filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join(' ');
      const text = cleanSpokenOutput(raw);
      if (!text) return { ok: false, status: 500, retryAfter: 30, error: `Empty reply (${cand?.finishReason || 'none'})` };
      return { ok: true, text, usedModel: model };
    } catch (err) {
      clearTimeout(timeoutId);
      const msg = err?.name === 'AbortError' ? 'Timeout (25s)' : err?.message || 'Network error';
      return { ok: false, status: 0, retryAfter: 25, error: msg };
    }
  }

  /* ---- Build ordered list of (key, provider, model) candidates ---- */
  function buildAttempts(keys, overrideModel) {
    const attempts = [];
    keys.forEach((key, idx) => {
      const provider = detectProvider(key);
      if (provider === 'nvidia_unsupported') return;

      if (provider === 'groq') {
        const models = idx === 0 && overrideModel
          ? [overrideModel, ...GROQ_FREE_MODELS.filter((m) => m !== overrideModel)]
          : GROQ_FREE_MODELS;
        models.forEach((model) => attempts.push({ key, keyIndex: idx + 1, provider, model }));
      } else {
        const model = idx === 0 && overrideModel ? overrideModel : defaultModelFor(provider);
        attempts.push({ key, keyIndex: idx + 1, provider, model });
      }
    });
    return attempts;
  }

  async function ask(userText) {
    const cleanText = String(userText || '').trim();
    if (!cleanText) return '';

    if (!navigator.onLine) {
      return window.MAX_FALLBACK?.getReply(cleanText, 'offline') || 'You are offline.';
    }

    const keys = getAllKeys();
    if (!keys.length) {
      return window.MAX_FALLBACK?.getReply(cleanText, 'no_key') || 'Set your API key first.';
    }

    // Return cached reply if same question is repeated during testing/stage demo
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

    const overrideModel = safeGet(MODEL_STORAGE).trim();
    const attempts = buildAttempts(keys, overrideModel);
    let lastStatus = 0;

    try {
      for (let i = 0; i < attempts.length; i += 1) {
        const item = attempts[i];
        const slotId = `${item.key.slice(0, 12)}::${item.model}`;
        if (isCoolingDown(slotId)) continue;

        const result =
          item.provider === 'gemini'
            ? await callGemini(item.key, item.model, cleanText)
            : await callOpenAICompat(item.provider, item.key, item.model, cleanText);

        if (result.ok) {
          history.push({ role: 'user', text: cleanText });
          history.push({ role: 'assistant', text: result.text });
          while (history.length > MAX_HISTORY_TURNS * 2) history.splice(0, 2);

          replyCache.set(cacheKey, { text: result.text, ts: Date.now() });
          if (replyCache.size > 40) replyCache.delete(replyCache.keys().next().value);

          window.MAX_UI?.addAuditLog(
            `AI OK: ${item.provider.toUpperCase()} (${result.usedModel}) [Key #${item.keyIndex}]`,
            'safe'
          );
          return result.text;
        }

        lastStatus = result.status;
        if (result.status === 429 || result.status === 404) {
          markCooldown(slotId, result.retryAfter);
        }
        window.MAX_UI?.addAuditLog(
          `${item.provider.toUpperCase()} #${item.keyIndex} (${item.model}) -> ${result.error}`,
          'warn'
        );
      }

      if (lastStatus === 429) return window.MAX_FALLBACK?.getReply(cleanText, 'rate_limit');
      if (lastStatus === 404) return window.MAX_FALLBACK?.getReply(cleanText, 'model_not_found');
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