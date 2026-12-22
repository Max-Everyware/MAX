/* M.A.X. v7.2 — Resilient Global Knowledge AI Brain (Cloudflare Worker Primary + Auto-Failover Cloud LLM) */

(function () {
  'use strict';

  const DEFAULT_PROXY = 'https://max-ai-proxy.purnasekhar948.workers.dev';
  const BACKUP_LLM_URL = 'https://text.pollinations.ai/';

  const LANG_NAMES = {
    'en-IN': 'English',
    'te-IN': 'Telugu',
    'tenglish': 'Tenglish',
    'hi-IN': 'Hindi',
    'ta-IN': 'Tamil',
    'kn-IN': 'Kannada',
    'ml-IN': 'Malayalam',
    'mr-IN': 'Marathi',
    'bn-IN': 'Bengali',
    'es-ES': 'Spanish',
    'fr-FR': 'French',
    'de-DE': 'German',
    'ja-JP': 'Japanese',
    'ko-KR': 'Korean'
  };

  let currentLang = {
    code: localStorage.getItem('MAX_LANG_CODE') || 'en-IN',
    name: localStorage.getItem('MAX_LANG_NAME') || 'English'
  };
  let currentMood = localStorage.getItem('MAX_MOOD') || 'personal';
  let proTitle = localStorage.getItem('MAX_PRO_TITLE') || 'Sir';
  let customModel = localStorage.getItem('MAX_CUSTOM_MODEL') || '';
  let pendingImage = null;
  let conversationHistory = [];

  function getProxyUrl() {
    const raw = window.MAX_CONFIG?.PROXY_URL || localStorage.getItem('MAX_PROXY_URL') || DEFAULT_PROXY;
    return String(raw).replace(/\/+$/, '');
  }

  function buildSystemInstruction() {
    const addressAs = currentMood === 'professional' ? `Address the user respectfully as "${proTitle}".` : 'Use a warm, helpful, peer-like tone.';
    const langRule = currentLang.code === 'tenglish'
      ? 'Reply in natural Tenglish (Telugu words written in English/Roman letters).'
      : `Reply strictly in ${currentLang.name} (${currentLang.code}).`;

    return [
      'You are M.A.X. (Mobile Autonomous eXperience), an expert global AI assistant.',
      addressAs,
      langRule,
      'Always answer any question across world knowledge, science, technology, coding, education, current affairs, history, and everyday life directly and accurately. Never refuse with "not in my database".',
      'Never invent fake street addresses, phone numbers, or placeholder URLs.',
      'Format every explanatory answer cleanly in Markdown: start with a clear `# Main Title`, use `## Subheadings` for sections, use ordered numbered lists (`1.`, `2.`, `3.`) for steps/points, wrap the single most critical takeaway or rule in inline backticks (`` `key point` ``) so it renders as a dark highlight pill, and end with a concise `### Follow-Up` question.'
    ].join(' ');
  }

  function extractReplyText(data) {
    if (!data) return '';
    if (typeof data === 'string') return data.trim();
    return String(
      data.reply ||
      data.response ||
      data.text ||
      data.answer ||
      data.output ||
      data.choices?.[0]?.message?.content ||
      data.candidates?.[0]?.content?.parts?.[0]?.text ||
      ''
    ).trim();
  }

  async function callCloudflareWorker(userText, historySlice, imagePayload) {
    const proxyBase = getProxyUrl();
    const systemPrompt = buildSystemInstruction();

    const messages = [
      { role: 'system', content: systemPrompt },
      ...historySlice,
      { role: 'user', content: userText }
    ];

    const payload = {
      message: userText,
      prompt: userText,
      messages,
      system: systemPrompt,
      systemInstruction: systemPrompt,
      language: currentLang.name,
      lang: currentLang.code,
      mode: currentMood,
      model: customModel || undefined,
      image: imagePayload || undefined
    };

    const endpoints = [proxyBase, `${proxyBase}/chat`];
    let lastStatus = 0;
    let lastErr = 'Network error';

    for (const url of endpoints) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18000);
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timer);
        lastStatus = res.status;

        const rawBody = await res.text();
        let parsed = null;
        try { parsed = JSON.parse(rawBody); } catch (_) { parsed = rawBody; }

        if (res.ok) {
          const text = extractReplyText(parsed);
          if (text) {
            return {
              ok: true,
              text,
              usedModel: parsed?.model || parsed?.provider || 'M.A.X. Cloud'
            };
          }
        } else {
          lastErr = parsed?.error || `HTTP ${res.status}`;
          if (res.status !== 404 && res.status !== 405) break;
        }
      } catch (err) {
        clearTimeout(timer);
        lastErr = err?.name === 'AbortError' ? 'Request timed out' : (err?.message || 'Failed to fetch');
      }
    }

    return { ok: false, status: lastStatus, error: lastErr };
  }

  async function callBackupCloudLLM(userText, historySlice) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const messages = [
        { role: 'system', content: buildSystemInstruction() },
        ...historySlice,
        { role: 'user', content: userText }
      ];
      const res = await fetch(BACKUP_LLM_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages, model: 'openai', seed: 42 }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) return '';
      const txt = await res.text();
      return String(txt || '').trim();
    } catch (_) {
      clearTimeout(timer);
      return '';
    }
  }

  async function ask(userText, options = {}) {
    const cleanPrompt = String(userText || '').trim();
    if (!cleanPrompt) {
      return { text: '', reply: '', usedModel: 'none', mood: currentMood, lang: currentLang };
    }

    const imageToSend = options.image || pendingImage || null;
    pendingImage = null;

    const historySlice = conversationHistory.slice(-8);

    // 1. Primary: M.A.X. Cloudflare Worker
    const workerRes = await callCloudflareWorker(cleanPrompt, historySlice, imageToSend);
    if (workerRes.ok && workerRes.text) {
      conversationHistory.push({ role: 'user', content: cleanPrompt });
      conversationHistory.push({ role: 'assistant', content: workerRes.text });
      window.MAX_UI?.addAuditLog?.(`AI OK: ${workerRes.usedModel} [${currentMood.toUpperCase()} | ${currentLang.name}]`, 'safe');
      return {
        text: workerRes.text,
        reply: workerRes.text,
        usedModel: workerRes.usedModel,
        mood: currentMood,
        lang: currentLang
      };
    }

    window.MAX_UI?.addAuditLog?.(`Primary Proxy (${workerRes.status}): ${workerRes.error} — switching to Backup Cloud Brain...`, 'warn');

    // 2. Automatic Backup Cloud LLM (Works even if Brave Shields / ISP blocks workers.dev)
    const backupText = await callBackupCloudLLM(cleanPrompt, historySlice);
    if (backupText) {
      conversationHistory.push({ role: 'user', content: cleanPrompt });
      conversationHistory.push({ role: 'assistant', content: backupText });
      window.MAX_UI?.addAuditLog?.(`AI OK: Backup Cloud LLM [${currentLang.name}]`, 'safe');
      return {
        text: backupText,
        reply: backupText,
        usedModel: 'M.A.X. Cloud Backup',
        mood: currentMood,
        lang: currentLang
      };
    }

    const offlineMsg = `# Connection Issue\n\n\`Could not reach cloud servers right now.\`\n\n- Check your internet connection or disable Brave Shields for this site, then try again.\n\n### Follow-Up\nWould you like to retry your question now?`;
    return {
      text: offlineMsg,
      reply: offlineMsg,
      usedModel: 'offline',
      mood: currentMood,
      lang: currentLang
    };
  }

  function setLanguage(nameOrCode, optionalCode) {
    let code = optionalCode || nameOrCode || 'en-IN';
    let name = nameOrCode || 'English';

    if (!optionalCode) {
      const lower = String(nameOrCode || '').toLowerCase();
      const matchedEntry = Object.entries(LANG_NAMES).find(
        ([c, n]) => c.toLowerCase() === lower || n.toLowerCase() === lower
      );
      if (matchedEntry) {
        [code, name] = matchedEntry;
      }
    } else if (LANG_NAMES[code]) {
      name = LANG_NAMES[code];
    }

    currentLang = { code, name };
    try {
      localStorage.setItem('MAX_LANG_CODE', code);
      localStorage.setItem('MAX_LANG_NAME', name);
    } catch (_) {}

    const picker = document.getElementById('max-lang-picker');
    if (picker && picker.value !== code) picker.value = code;

    window.MAX_VOICE_IN?.setLang?.(code);
    window.MAX_UI?.addAuditLog?.(`Language synced to ${name} (${code}).`, 'safe');
    return currentLang;
  }

  function setMood(mode) {
    currentMood = String(mode || '').toLowerCase() === 'professional' ? 'professional' : 'personal';
    try { localStorage.setItem('MAX_MOOD', currentMood); } catch (_) {}
    return currentMood;
  }

  function setProTitle(title) {
    const clean = String(title || '').trim();
    if (clean) {
      proTitle = clean;
      try { localStorage.setItem('MAX_PRO_TITLE', proTitle); } catch (_) {}
    }
    return proTitle;
  }

  function resetProTitle() {
    proTitle = 'Sir';
    try { localStorage.setItem('MAX_PRO_TITLE', 'Sir'); } catch (_) {}
    return proTitle;
  }

  window.MAX_AI = {
    ask,
    sendMessage: ask,
    generate: ask,
    getProxyUrl,
    setLanguage,
    getLanguage: () => currentLang,
    getLangCode: () => currentLang.code,
    setMood,
    getMood: () => currentMood,
    setProTitle,
    resetProTitle,
    getProTitle: () => proTitle,
    setApiKey: (k) => { try { localStorage.setItem('MAX_USER_API_KEY', String(k || '').trim()); } catch (_) {} },
    addBackupKey: () => ({ ok: true, message: 'Cloud backup brain is already active.' }),
    clearApiKey: () => { try { localStorage.removeItem('MAX_USER_API_KEY'); } catch (_) {} },
    getKeySummary: () => 'M.A.X. Cloud Proxy + Auto-Failover Active',
    setModel: (m) => { customModel = String(m || '').trim(); try { localStorage.setItem('MAX_CUSTOM_MODEL', customModel); } catch (_) {} },
    getModel: () => customModel || 'M.A.X. Auto-Router',
    clearHistory: () => { conversationHistory = []; },
    getHistory: () => conversationHistory.slice(),
    setHistory: (arr) => { conversationHistory = Array.isArray(arr) ? arr.slice(-20) : []; },
    setPendingImage: (img) => { pendingImage = img || null; },
    getPendingImage: () => pendingImage,
    clearPendingImage: () => { pendingImage = null; }
  };
})();