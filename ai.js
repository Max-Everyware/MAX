/* M.A.X. v7.4 — Guaranteed Plain-String AI Brain + Universal Language Picker Fix + Multi-Path Cloud Failover */

(function () {
  'use strict';

  const DEFAULT_PROXY = 'https://max-ai-proxy.purnasekhar948.workers.dev';
  const BACKUP_LLM_URL = 'https://text.pollinations.ai/';

  const LANGUAGES = [
    { code: 'en-IN', name: 'English', label: '🌐 English' },
    { code: 'te-IN', name: 'Telugu', label: '🌐 తెలుగు (Telugu)' },
    { code: 'tenglish', name: 'Tenglish', label: '🌐 Tenglish' },
    { code: 'hi-IN', name: 'Hindi', label: '🌐 हिंदी (Hindi)' },
    { code: 'ta-IN', name: 'Tamil', label: '🌐 தமிழ் (Tamil)' },
    { code: 'kn-IN', name: 'Kannada', label: '🌐 ಕನ್ನಡ (Kannada)' },
    { code: 'ml-IN', name: 'Malayalam', label: '🌐 മലയാളം (Malayalam)' },
    { code: 'mr-IN', name: 'Marathi', label: '🌐 मराठी (Marathi)' },
    { code: 'bn-IN', name: 'Bengali', label: '🌐 বাংলা (Bengali)' },
    { code: 'es-ES', name: 'Spanish', label: '🌐 Español' },
    { code: 'fr-FR', name: 'French', label: '🌐 Français' },
    { code: 'de-DE', name: 'German', label: '🌐 Deutsch' },
    { code: 'ja-JP', name: 'Japanese', label: '🌐 日本語' },
    { code: 'ko-KR', name: 'Korean', label: '🌐 한국어' }
  ];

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

  function findLanguageSelect() {
    return (
      document.getElementById('max-lang-picker') ||
      document.getElementById('lang-select') ||
      document.getElementById('language-select') ||
      document.getElementById('lang-picker') ||
      document.querySelector('header select, .topbar select, .top-bar select, select')
    );
  }

  function populateLanguagePicker() {
    const picker = findLanguageSelect();
    if (!picker) return;

    if (!picker.options.length) {
      picker.innerHTML = LANGUAGES.map(
        (l) => `<option value="${l.code}">${l.label}</option>`
      ).join('');
    }
    picker.value = currentLang.code;

    if (!picker.dataset.maxBound) {
      picker.dataset.maxBound = '1';
      picker.addEventListener('change', (e) => {
        setLanguage(e.target.value);
      });
    }
  }

  function buildSystemInstruction() {
    const addressAs = currentMood === 'professional'
      ? `Address the user respectfully as "${proTitle}".`
      : 'Use a warm, clear, helpful tone.';
    const langRule = currentLang.code === 'tenglish'
      ? 'Reply in natural Tenglish (Telugu words written in English/Roman letters).'
      : `Reply strictly in ${currentLang.name} (${currentLang.code}).`;

    return [
      'You are M.A.X. (Mobile Autonomous eXperience), an expert global AI assistant.',
      addressAs,
      langRule,
      'Answer any question across world knowledge, science, technology, coding, education, current affairs, history, and everyday life directly and accurately. Never say "not in my database".',
      'Never invent fake street addresses, phone numbers, or placeholder URLs.',
      'Format every explanatory response cleanly in Markdown: start with `# Main Title`, use `## Subheadings` for sections, use ordered numbered lists (`1.`, `2.`, `3.`) for steps/points, wrap the single most critical takeaway or formula in inline backticks (`` `key point` ``) so it renders as a dark highlight pill, and end with a concise `### Follow-Up` question.'
    ].join(' ');
  }

  function unwrapText(val) {
    if (val && typeof val === 'object') {
      return String(val.cleanText || val.sanitizedText || val.scrubbedText || val.text || val.prompt || val.message || '').trim();
    }
    return String(val ?? '').trim();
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

    let lastStatus = 0;
    let lastError = 'Network error';

    for (const url of [proxyBase, `${proxyBase}/chat`]) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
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
          lastError = parsed?.error || `HTTP ${res.status}`;
          if (res.status !== 404 && res.status !== 405) break;
        }
      } catch (err) {
        clearTimeout(timer);
        lastError = err?.name === 'AbortError' ? 'Timed out' : (err?.message || 'Failed to fetch');
      }
    }

    return { ok: false, status: lastStatus, error: lastError };
  }

  async function callBackupCloudLLM(userText, historySlice) {
    // 1. Try JSON POST
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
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
      if (res.ok) {
        const txt = String(await res.text() || '').trim();
        if (txt) return txt;
      }
    } catch (_) {}

    // 2. Fallback simple GET (avoids CORS preflight blocks on strict browsers)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      const getUrl = `${BACKUP_LLM_URL}${encodeURIComponent(userText)}?model=openai&system=${encodeURIComponent(buildSystemInstruction())}`;
      const res = await fetch(getUrl, { method: 'GET', signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) {
        const txt = String(await res.text() || '').trim();
        if (txt) return txt;
      }
    } catch (_) {}

    return '';
  }

  async function ask(userText, options = {}) {
    const cleanPrompt = unwrapText(userText);
    if (!cleanPrompt) return '';

    const imageToSend = options.image || pendingImage || null;
    pendingImage = null;
    const historySlice = conversationHistory.slice(-8);

    const workerRes = await callCloudflareWorker(cleanPrompt, historySlice, imageToSend);
    if (workerRes.ok && workerRes.text) {
      conversationHistory.push({ role: 'user', content: cleanPrompt });
      conversationHistory.push({ role: 'assistant', content: workerRes.text });
      window.MAX_UI?.addAuditLog?.(`AI OK: ${workerRes.usedModel} [${currentMood.toUpperCase()} | ${currentLang.name}]`, 'safe');
      return workerRes.text;
    }

    window.MAX_UI?.addAuditLog?.(`Primary Proxy (${workerRes.status}): ${workerRes.error} — using Cloud Backup...`, 'warn');

    const backupText = await callBackupCloudLLM(cleanPrompt, historySlice);
    if (backupText) {
      conversationHistory.push({ role: 'user', content: cleanPrompt });
      conversationHistory.push({ role: 'assistant', content: backupText });
      window.MAX_UI?.addAuditLog?.(`AI OK: Cloud Backup [${currentLang.name}]`, 'safe');
      return backupText;
    }

    return `# Connection Issue\n\n\`Could not reach cloud servers right now.\`\n\n- Check your internet or disable Brave Shields for this site, then retry.\n\n### Follow-Up\nWould you like to retry now?`;
  }

  function setLanguage(nameOrCode, optionalCode) {
    let code = optionalCode || nameOrCode || 'en-IN';
    let name = nameOrCode || 'English';

    const matched = LANGUAGES.find(
      (l) => l.code.toLowerCase() === String(code).toLowerCase() || l.name.toLowerCase() === String(nameOrCode).toLowerCase()
    );
    if (matched) {
      code = matched.code;
      name = matched.name;
    }

    currentLang = { code, name };
    try {
      localStorage.setItem('MAX_LANG_CODE', code);
      localStorage.setItem('MAX_LANG_NAME', name);
    } catch (_) {}

    populateLanguagePicker();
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

  document.addEventListener('DOMContentLoaded', () => {
    populateLanguagePicker();
    setTimeout(populateLanguagePicker, 400);

    if (window.MAX_UI && typeof window.MAX_UI.addMessage === 'function' && !window.MAX_UI._objGuard) {
      const origAdd = window.MAX_UI.addMessage.bind(window.MAX_UI);
      window.MAX_UI.addMessage = function (role, content, ...rest) {
        const safeContent = (content && typeof content === 'object')
          ? (content.text || content.reply || content.cleanText || content.message || '')
          : content;
        return origAdd(role, safeContent, ...rest);
      };
      window.MAX_UI._objGuard = true;
    }
  });

  window.MAX_AI = {
    ask,
    sendMessage: ask,
    generate: ask,
    getProxyUrl,
    LANGUAGES,
    SUPPORTED_LANGUAGES: LANGUAGES,
    getLanguages: () => LANGUAGES.slice(),
    getSupportedLanguages: () => LANGUAGES.slice(),
    populateLanguagePicker,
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