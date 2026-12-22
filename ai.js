/* M.A.X. v6.0 — Structured Multilingual AI Brain (Rich Headings, Dark Highlight Pills, Follow-Ups, Vision) */

(function () {
  'use strict';

  const GLOBAL_PROXY_URL = 'https://max-ai-proxy.purnasekhar948.workers.dev';

  const PRIMARY_KEY_STORAGE = 'MAX_GEMINI_API_KEY';
  const BACKUP_KEYS_STORAGE = 'MAX_BACKUP_API_KEYS';
  const MODEL_STORAGE = 'MAX_GEMINI_MODEL';
  const LANG_NAME_STORAGE = 'MAX_LANG_NAME';
  const LANG_CODE_STORAGE = 'MAX_LANG_CODE';
  const PRO_TITLE_STORAGE = 'MAX_PRO_TITLE';
  const MAX_HISTORY_TURNS = 5;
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
    return safeGet(PRO_TITLE_STORAGE).trim() || 'Sir';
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
    window.MAX_VOICE?.setLang?.(cleanCode);
    const langSelect = document.getElementById('max-lang-picker');

    if (langSelect) {
      const opt = Array.from(langSelect.options).find(
        (o) => o.dataset.name?.toLowerCase() === cleanName.toLowerCase() ||
          o.value.split('|')[1]?.toLowerCase() === cleanCode.toLowerCase()
      );
      if (opt) langSelect.value = opt.value;
    }

    window.MAX_UI?.addAuditLog(`Language synced to ${cleanName} (${cleanCode}).`, 'safe');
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
    if (provider === 'nvidia_unsupported') return false;
    safeSet(PRIMARY_KEY_STORAGE, clean);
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
  }

  function getModel() {
    return safeGet(MODEL_STORAGE).trim() || (isProxyConfigured() ? 'M.A.X. Cloud v6.0' : GROQ_FREE_MODELS[0]);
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
    return [
      `Mode: ${mood.toUpperCase()}${mood === 'professional' ? ` (${getProTitle()})` : ''}`,
      `Language: ${lang.name} (${lang.code})`,
      isProxyConfigured() ? 'Cloud Proxy + Vision + Geo-RAG: ACTIVE' : 'Local Key Mode'
    ].join(' | ');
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

  /* Keep rich Markdown intact (# headings, lists, **bold**, `dark highlight pills`, code fences) */
  function cleanModelOutput(raw) {
    return String(raw || '')
      .replace(/<think>[\s\S]*?<\/think>/gi, '')
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function buildSystemInstruction() {
    const mood = window.MAX_UI?.getActiveMood?.() || 'personal';
    const ageRule = window.MAX_AGE_POLICY?.getPromptRule?.() || '';
    const lang = getLanguage();
    const proTitle = getProTitle();
    const userObj = window.MAX_AUTH?.getUser?.();
    const userContext = userObj?.name && userObj.name !== 'User' ? `Active user profile name: ${userObj.name}.` : '';

    const personaRule =
      mood === 'professional'
        ? `MODE: PROFESSIONAL EXECUTIVE ASSISTANT. Be sharp, articulate, and well-structured. Always address the user respectfully with "${proTitle}" at the end of your response.`
        : 'MODE: PERSONAL ALL-ROUNDER COMPANION. Be friendly, energetic, clear, and deeply helpful across studies, coding, tech, and daily life.';

    let langRule = '';
    if (lang.name.toLowerCase() === 'tenglish') {
      langRule = 'STRICT LANGUAGE LOCK: Write ONLY in natural conversational Tenglish (Telugu in English letters mixed with simple English).';
    } else if (lang.name.toLowerCase() !== 'english') {
      langRule = `STRICT LANGUAGE LOCK: Reply 100% in ${lang.name} using its native script (except code blocks or exact technical terms).`;
    } else {
      langRule = 'Reply in crisp English unless the user explicitly writes in another language.';
    }

    const structureRule = [
      'FORMATTING & STRUCTURE RULES (MANDATORY — NEVER WRITE ONE GIANT UNSTRUCTURED PARAGRAPH):',
      '1. For informational, academic, coding, how-to, or analytical questions, deliver a thorough, well-organized answer:',
      '   - Begin with a clear main heading using `# Main Title`.',
      '   - Organize subtopics with `## Subheading` sections.',
      '   - Use numbered lists (`1.`, `2.`, `3.`) for sequential steps or ordered explanations, and bullet points (`-`) for features/details.',
      '   - CRITICAL HIGHLIGHT RULE: Wrap the single most important takeaway phrase, core rule, command, or key point in inline backticks like `key takeaway here` so the UI renders it as a high-contrast dark highlight pill. Use `**bold**` for secondary labels.',
      '   - End every explanatory answer with a short, genuinely useful follow-up question under `### Next Step` (e.g., asking if they want code examples, a deeper breakdown, or practice questions).',
      '2. For simple greetings or 1-line confirmations, reply concisely in 1-2 lines while still highlighting the key phrase in backticks.'
    ].join('\n');

    return [
      `You are ${window.MAX_CONFIG?.assistantName || 'M.A.X.'}, an autonomous voice, vision, and gesture AI assistant with AI Shield Mode, Hand Gestures, and Live World Location lookup.`,
      'GLOBAL KNOWLEDGE RULE: Always provide a direct, accurate, comprehensive answer for valid world-knowledge, academic, scientific, coding, historical, current-affairs, technical, or everyday-life questions. Never say "not in my database" or imply that a valid question is outside your knowledge.',
      'FACTUAL ACCURACY RULE: Never invent or guess street addresses, phone numbers, or URLs (including placeholders such as "123, ABC Street"). If a detail is not verified, say so plainly.',
      userContext,
      personaRule,
      langRule,
      ageRule,
      structureRule
    ]
      .filter(Boolean)
      .join('\n\n');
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
    const timeoutId = setTimeout(() => controller.abort(), 28000);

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

      const text = cleanModelOutput(data.text);
      if (!text) return { ok: false, status: 500, error: 'Empty cloud reply' };
      return { ok: true, text, usedModel: data.model || 'auto', keySlot: data.keySlot || 1 };
    } catch (err) {
      clearTimeout(timeoutId);
      const msg = err?.name === 'AbortError' ? 'Timeout (28s)' : err?.message || 'Proxy unreachable';
      return { ok: false, status: 0, error: msg };
    }
  }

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
          body: JSON.stringify({ model, messages, temperature: 0.55, max_tokens: 1400 })
        });
        if (!res.ok) continue;
        const data = await res.json();
        const text = cleanModelOutput(data?.choices?.[0]?.message?.content || '');
        if (text) return { ok: true, text, usedModel: data?.model || model };
      } catch (_) {}
    }
    return { ok: false, status: 429, error: 'Local key exhausted' };
  }

  function needsLiveFacts(query) {
    return /\b(who|what|when|where|which|whose|whom|current|latest|today|recent|address|phone|website|population|capital|location|located|price|winner|president|ceo|founder|born|died|election|weather|distance|nearby|map|how many|how much|how far)\b/i.test(query) ||
      /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3}\b/.test(query) ||
      /\b(?:in|near|at|around)\s+[A-Z][a-z]+/i.test(query);
  }

  function safeSearchQuery(query) {
    return String(query || '')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, ' ')
      .replace(/\b(?:\+?\d[\d\s().-]{7,}\d)\b/g, ' ')
      .replace(/\b(?:my name is|my address is|my phone is|my number is|my home is|my location is)\b[\s\S]*$/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240);
  }

  function firstRelatedAnswer(items) {
    if (!Array.isArray(items)) return '';
    for (const item of items) {
      if (item?.Text) return String(item.Text).trim();
      const nested = firstRelatedAnswer(item?.Topics);
      if (nested) return nested;
    }
    return '';
  }

  async function fetchFactualContext(userText) {
    let timeoutId = null;
    try {
      if (!navigator.onLine || !needsLiveFacts(userText)) return '';
      const query = safeSearchQuery(userText);
      if (!query) return '';
      const title = query
        .replace(/^(?:who|what|when|where|which|tell me about|explain|find|search for)\s+/i, '')
        .replace(/^(?:is|was|are|were|did|does|do|has|have)\s+/i, '')
        .replace(/\b(?:is|was|are|were|did|does|do|has|have|the|a|an|in|on|at|of|for|to|born|died|located|population|capital|address|phone|website)\b/gi, ' ')
        .replace(/[?!.]+$/g, '')
        .replace(/\s+/g, ' ')
        .replace(/\s+/g, '_')
        .trim();
      if (!title) return '';

      const controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), 1500);
      const wikipediaUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
      const duckDuckGoUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
      const fetchJson = async (url) => {
        try {
          const response = await fetch(url, { signal: controller.signal });
          if (!response.ok) return null;
          return await response.json();
        } catch (_) {
          return null;
        }
      };

      const results = await Promise.allSettled([
        fetchJson(wikipediaUrl),
        fetchJson(duckDuckGoUrl)
      ]);
      const wiki = results[0].status === 'fulfilled' ? results[0].value : null;
      const ddg = results[1].status === 'fulfilled' ? results[1].value : null;
      const excerpts = [];
      const wikiText = String(wiki?.extract || '').trim();
      if (wikiText) {
        const wikiSource = wiki?.content_urls?.desktop?.page || wikipediaUrl;
        excerpts.push(`Wikipedia (${wiki?.title || title}): ${wikiText.slice(0, 1200)}\nSource: ${wikiSource}`);
      }
      const ddgText = String(ddg?.AbstractText || ddg?.Answer || firstRelatedAnswer(ddg?.RelatedTopics) || '').trim();
      if (ddgText) {
        const ddgSource = ddg?.AbstractURL || ddg?.Results?.[0]?.FirstURL || duckDuckGoUrl;
        excerpts.push(`DuckDuckGo Instant Answer: ${ddgText.slice(0, 1200)}\nSource: ${ddgSource}`);
      }
      return excerpts.join('\n\n');
    } catch (_) {
      return '';
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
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

    const pendingImg = window.MAX_UI?.consumePendingImage?.() || '';
    const mood = window.MAX_UI?.getActiveMood?.() || 'personal';
    const lang = getLanguage();
    const titlePart = mood === 'professional' ? `::${getProTitle()}` : '';
    const cacheKey = `${lang.code}::${mood}${titlePart}::${cleanText.toLowerCase()}`;
    const factualQuery = needsLiveFacts(cleanText);

    if (!pendingImg && !factualQuery) {
      const cached = replyCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        window.MAX_UI?.addAuditLog('Instant local cache hit.', 'safe');
        return cached.text;
      }
    }

    if (inFlight) {
      return mood === 'professional'
        ? `Please wait a moment while I complete your previous request, ${getProTitle()}.`
        : 'Previous answer generate avuthundhi bro — 2 seconds aagandi.';
    }

    inFlight = true;
    const orbLabel = document.getElementById('orb-label');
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

          if (!pendingImg && !factualQuery) {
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
        window.MAX_UI?.addAuditLog(
          `Cloud Proxy failed: status=${res.status}; error=${res.error || 'Unknown worker error'}`,
          'warn'
        );
      }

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

      const liveContext = await fetchFactualContext(cleanText);
      if (factualQuery && liveContext) {
        return `# Live Source Findings\n\n${liveContext}\n\n` +
          `\`These excerpts are source-backed; confirm details directly with the linked sources.\`\n\n` +
          `### Follow-Up\nWould you like me to compare or explain these sources?`;
      }
      if (lastStatus === 429) return window.MAX_FALLBACK?.getReply(cleanText, 'rate_limit');
      return `# M.A.X. Answer\n\nI could not reach the live model for this question. ` +
        `\`Please retry when the cloud connection is available.\`\n\n` +
        `### Follow-Up\nShould I try answering in a more general form now?`;
    } finally {
      inFlight = false;
      if (orbLabel && /THINKING|ANALYZING/.test(orbLabel.textContent)) {
        orbLabel.textContent = 'READY';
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