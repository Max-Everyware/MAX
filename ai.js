/* M.A.X. v2.0 — Free-Tier Gemini REST API Brain (Auto-Model + Thinking-Safe + Diagnostics) */

(function () {
  'use strict';

  const KEY_STORAGE = 'MAX_GEMINI_API_KEY';
  const MODEL_STORAGE = 'MAX_GEMINI_MODEL';
  const MAX_HISTORY_TURNS = 8;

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
    return safeGet(MODEL_STORAGE).trim() || window.MAX_CONFIG?.model || 'gemini-flash-latest';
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

  async function autoDetectModel(apiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
      );
      if (!res.ok) {
        window.MAX_UI?.addAuditLog(`Model list check failed (HTTP ${res.status}).`, 'warn');
        return '';
      }
      const data = await res.json();
      const models = Array.isArray(data.models) ? data.models : [];

      const textModels = models
        .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map((m) => String(m.name || '').replace(/^models\//i, ''))
        .filter((id) => id && !/(embedding|imagen|veo|tts|audio|live|image|vision|robotics|computer-use)/i.test(id));

      const flashModels = textModels.filter((id) => /gemini.*flash/i.test(id));
      return (
        flashModels.find((id) => id === 'gemini-flash-latest') ||
        flashModels.find((id) => /flash(?!.*lite)/i.test(id)) ||
        flashModels[0] ||
        textModels.find((id) => /^gemini/i.test(id)) ||
        ''
      );
    } catch (err) {
      window.MAX_UI?.addAuditLog(`Model auto-detect error: ${err?.message || 'network'}`, 'warn');
      return '';
    }
  }

  async function callGenerate(model, apiKey, contents) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);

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
            maxOutputTokens: 2048
          }
        })
      });
      clearTimeout(timeoutId);
      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      throw err;
    }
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

    let model = getModel();
    const contents = [
      ...history,
      { role: 'user', parts: [{ text: cleanText }] }
    ];

    try {
      let res = await callGenerate(model, apiKey, contents);

      if (res.status === 404) {
        window.MAX_UI?.addAuditLog(`Model "${model}" returned 404 — auto-detecting active model...`, 'warn');
        const detected = await autoDetectModel(apiKey);
        if (detected && detected !== model) {
          model = detected;
          setModel(model);
          res = await callGenerate(model, apiKey, contents);
        }
      }

      if (res.status === 429) {
        window.MAX_UI?.addAuditLog(`Gemini rate limit (429) on ${model}.`, 'warn');
        return window.MAX_FALLBACK?.getReply(cleanText, 'rate_limit');
      }
      if (res.status === 404) {
        window.MAX_UI?.addAuditLog(`Gemini model "${model}" returned 404.`, 'warn');
        return window.MAX_FALLBACK?.getReply(cleanText, 'model_not_found');
      }
      if (!res.ok) {
        let errDetail = `HTTP ${res.status}`;
        try {
          const errJson = await res.json();
          if (errJson?.error?.message) errDetail = `${res.status}: ${errJson.error.message.slice(0, 100)}`;
        } catch (_) {}
        window.MAX_UI?.addAuditLog(`Gemini API error (${errDetail})`, 'danger');
        return window.MAX_FALLBACK?.getReply(cleanText, 'network_error');
      }

      const data = await res.json();
      const cand = data?.candidates?.[0];
      const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
      const rawReply = parts
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join(' ');
      const reply = rawReply.replace(/[*#_`~]/g, '').replace(/\s+/g, ' ').trim();

      if (!reply) {
        const reason = cand?.finishReason || data?.promptFeedback?.blockReason || 'empty';
        window.MAX_UI?.addAuditLog(`Gemini returned empty text (reason: ${reason}) on ${model}.`, 'warn');
        return window.MAX_FALLBACK?.getReply(cleanText, 'network_error');
      }

      history.push({ role: 'user', parts: [{ text: cleanText }] });
      history.push({ role: 'model', parts: [{ text: reply }] });
      while (history.length > MAX_HISTORY_TURNS * 2) {
        history.splice(0, 2);
      }

      return reply;
    } catch (err) {
      const msg = err?.name === 'AbortError' ? 'Request timed out (25s)' : `${err?.name || 'Error'}: ${err?.message || 'fetch failed'}`;
      window.MAX_UI?.addAuditLog(`Gemini fetch failed (${msg})`, 'danger');
      return window.MAX_FALLBACK?.getReply(cleanText, 'network_error');
    }
  }

  window.MAX_AI = {
    hasKey,
    setApiKey,
    clearApiKey,
    getModel,
    setModel,
    autoDetectModel,
    clearHistory,
    ask
  };
})();