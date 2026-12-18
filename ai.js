/* M.A.X. v2.0 — Free-Tier Gemini REST API Brain (window.MAX_AI, Zero Hardcoded Keys) */

(function () {
  'use strict';

  const KEY_STORAGE = 'MAX_GEMINI_API_KEY';
  const MODEL_STORAGE = 'MAX_GEMINI_MODEL';
  const MAX_HISTORY_TURNS = 8; // 8 user + 8 model entries

  let history = [];

  const DEFAULT_PERSONAS = {
    study: 'You are a smart, helpful general-purpose AI assistant and study tutor. Answer any question accurately (general knowledge, places, science, coding, daily life) in clear English with natural light Tenglish if the user speaks Tenglish.',
    bro: 'You are a sharp, friendly personal AI assistant (like an upgraded Siri). Answer any general question naturally in conversational English or Tenglish. Stay direct, accurate, and concise.',
    stage: 'You are presenting live on stage. Sound sharp, confident, and futuristic, answering any general or technical question clearly in 1 to 3 punchy sentences.'
  };

  function safeGet(key) {
    try {
      return localStorage.getItem(key) || '';
    } catch (_) {
      return '';
    }
  }

  function hasKey() {
    return Boolean(safeGet(KEY_STORAGE).trim());
  }

  function setApiKey(key) {
    const clean = String(key || '').trim();
    if (!clean) return false;
    try {
      localStorage.setItem(KEY_STORAGE, clean);
    } catch (_) {
      return false;
    }
    window.MAX_UI?.addAuditLog('Gemini API key saved safely in local browser storage.', 'safe');
    return true;
  }

  function clearApiKey() {
    try {
      localStorage.removeItem(KEY_STORAGE);
    } catch (_) {}
    window.MAX_UI?.addAuditLog('Gemini API key cleared from local storage.', 'warn');
  }

  function getModel() {
    // Check Google AI Studio for active Flash model IDs; override anytime via "set model <ID>"
    return safeGet(MODEL_STORAGE).trim() || window.MAX_CONFIG?.model || 'gemini-2.5-flash';
  }

  function setModel(modelName) {
    const clean = String(modelName || '').trim().replace(/^models\//i, '');
    if (!clean) return false;
    try {
      localStorage.setItem(MODEL_STORAGE, clean);
    } catch (_) {
      return false;
    }
    window.MAX_UI?.addAuditLog(`Gemini model updated to ${clean}.`, 'safe');
    return true;
  }

  function clearHistory() {
    history = [];
  }

  function buildSystemInstruction() {
    const mood = window.MAX_UI?.getActiveMood?.() || 'study';
    const customPersona = window.MAX_CONFIG?.personas?.[mood];
    const persona = customPersona || DEFAULT_PERSONAS[mood] || DEFAULT_PERSONAS.study;
    const ageRule = window.MAX_AGE_POLICY?.getPromptRule?.() || '';

    return [
      `You are ${window.MAX_CONFIG?.assistantName || 'M.A.X. (Mobile Autonomous eXperience)'}, a general-purpose voice-first AI assistant.`,
      'Answer any real-world question (locations, colleges, facts, science, coding, advice, daily tasks) directly and accurately. Do NOT bring up tech fests or stalls unless the user explicitly asks about them.',
      persona,
      ageRule,
      'VOICE OUTPUT RULE: Reply in plain spoken sentences only. Do NOT use markdown asterisks, hashtags, backticks, or bullet symbols because replies are read aloud by Text-to-Speech. Keep answers crisp and natural (2 to 4 sentences unless detailed explanation is asked).'
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  async function ask(userText) {
    const cleanText = String(userText || '').trim();
    if (!cleanText) return '';

    if (!navigator.onLine) {
      return window.MAX_FALLBACK?.getReply(cleanText, 'offline') || 'You are offline.';
    }

    const apiKey = safeGet(KEY_STORAGE).trim();
    if (!apiKey) {
      return window.MAX_FALLBACK?.getReply(cleanText, 'no_key') || 'Set your Gemini API key first.';
    }

    const model = getModel();
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const contents = [
      ...history,
      { role: 'user', parts: [{ text: cleanText }] }
    ];

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 14000);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: buildSystemInstruction() }]
          },
          contents,
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 420
          }
        })
      });

      clearTimeout(timeoutId);

      if (res.status === 429) {
        return window.MAX_FALLBACK?.getReply(cleanText, 'rate_limit');
      }
      if (res.status === 404) {
        window.MAX_UI?.addAuditLog(`Gemini model "${model}" returned 404.`, 'warn');
        return window.MAX_FALLBACK?.getReply(cleanText, 'model_not_found');
      }
      if (!res.ok) {
        window.MAX_UI?.addAuditLog(`Gemini API error HTTP ${res.status}.`, 'warn');
        return window.MAX_FALLBACK?.getReply(cleanText, 'network_error');
      }

      const data = await res.json();
      const rawReply =
        data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join(' ') || '';
      const reply = rawReply.replace(/[*#_`~]/g, '').replace(/\s+/g, ' ').trim();

      if (!reply) {
        return window.MAX_FALLBACK?.getReply(cleanText, 'network_error');
      }

      history.push({ role: 'user', parts: [{ text: cleanText }] });
      history.push({ role: 'model', parts: [{ text: reply }] });
      while (history.length > MAX_HISTORY_TURNS * 2) {
        history.splice(0, 2);
      }

      return reply;
    } catch (_) {
      clearTimeout(timeoutId);
      return window.MAX_FALLBACK?.getReply(cleanText, 'network_error');
    }
  }

  window.MAX_AI = {
    hasKey,
    setApiKey,
    clearApiKey,
    getModel,
    setModel,
    clearHistory,
    ask
  };
})();