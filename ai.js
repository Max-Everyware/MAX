/* M.A.X. v2.0 — Fast Global Gemini AI Brain (Live Google Search Grounding + Auto-Fallback) */

(function () {
  'use strict';

  const KEY_STORAGE = 'MAX_GEMINI_API_KEY';
  const MODEL_STORAGE = 'MAX_GEMINI_MODEL';
  const SEARCH_STORAGE = 'MAX_WEB_SEARCH_ENABLED';
  const MAX_HISTORY_TURNS = 8;

  let history = [];
  let sessionSearchBlocked = false;
  let sessionThinkingBlocked = false;

  const DEFAULT_PERSONAS = {
    study: 'You are a smart, helpful general-purpose AI assistant and study tutor. Answer any global or local question accurately (places, colleges, science, history, coding, current affairs, daily life) in clear English with natural light Tenglish when the user speaks Tenglish.',
    bro: 'You are a sharp, friendly personal AI assistant (like an upgraded Siri). Answer any global or real-world question naturally in conversational English or Tenglish. Stay direct, accurate, and concise.',
    stage: 'You are presenting live on stage. Sound sharp, confident, and futuristic, answering any general, current, or technical question clearly in 1 to 3 punchy sentences.'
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
      sessionSearchBlocked = false;
      sessionThinkingBlocked = false;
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
      sessionSearchBlocked = false;
      sessionThinkingBlocked = false;
    } catch (_) {
      return false;
    }
    window.MAX_UI?.addAuditLog(`Gemini model updated to ${clean}.`, 'safe');
    return true;
  }

  function isWebSearchEnabled() {
    return safeGet(SEARCH_STORAGE) !== 'off';
  }

  function setWebSearch(enabled) {
    try {
      localStorage.setItem(SEARCH_STORAGE, enabled ? 'on' : 'off');
      if (enabled) sessionSearchBlocked = false;
    } catch (_) {}
    window.MAX_UI?.addAuditLog(`Live Google Search grounding ${enabled ? 'ON' : 'OFF'}.`, 'safe');
  }

  function clearHistory() {
    history = [];
  }

  function buildSystemInstruction() {
    const mood = window.MAX_UI?.getActiveMood?.() || 'study';
    const customPersona = window.MAX_CONFIG?.personas?.[mood];
    const persona = customPersona || DEFAULT_PERSONAS[mood] || DEFAULT_PERSONAS.study;
    const ageRule = window.MAX_AGE_POLICY?.getPromptRule?.() || '';
    const today = new Date().toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    return [
      `You are ${window.MAX_CONFIG?.assistantName || 'M.A.X. (Mobile Autonomous eXperience)'}, a general-purpose voice-first AI assistant. Today is ${today}.`,
      'Answer ANY global or local question directly and accurately (world knowledge, Indian colleges & locations, live news, sports, coding, science, daily help). Use Google Search when up-to-date or specific local facts are needed. Never talk about tech fests or stalls unless explicitly asked.',
      persona,
      ageRule,
      'VOICE OUTPUT RULE: Reply in plain spoken sentences only. Do NOT use markdown asterisks, hashtags, backticks, links, or bullet symbols because replies are read aloud by Text-to-Speech. Keep answers crisp and natural (2 to 4 sentences unless detailed explanation is requested).'
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  async function autoDetectModel(apiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
      );
      if (!res.ok) return '';
      const data = await res.json();
      const models = Array.isArray(data.models) ? data.models : [];

      const textModels = models
        .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map((m) => String(m.name || '').replace(/^models\//i, ''))
        .filter((id) => id && !/(embedding|imagen|veo|tts|audio|live|image|vision|robotics|computer-use)/i.test(id));

      const flashModels = textModels.filter((id) => /gemini.*flash/i.test(id));
      return (
        flashModels.find((id) => /flash-lite/i.test(id)) ||
        flashModels.find((id) => id === 'gemini-flash-latest') ||
        flashModels[0] ||
        textModels.find((id) => /^gemini/i.test(id)) ||
        ''
      );
    } catch (_) {
      return '';
    }
  }

  async function callGenerate(model, apiKey, contents, opts) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 45000);

    const generationConfig = {
      temperature: 0.7,
      maxOutputTokens: 1024
    };

    // LOW thinking level keeps replies fast (avoids 25s timeouts)
    if (opts.useLowThinking) {
      generationConfig.thinkingConfig = { thinkingLevel: 'LOW' };
    }

    const payload = {
      systemInstruction: {
        parts: [{ text: buildSystemInstruction() }]
      },
      contents,
      generationConfig
    };

    // Enable live Google Search grounding for global & real-time facts
    if (opts.useSearch) {
      payload.tools = [{ google_search: {} }];
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(payload)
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

    const orbLabel = document.getElementById('orb-label');
    const prevLabel = orbLabel ? orbLabel.textContent : '';
    if (orbLabel) orbLabel.textContent = 'SEARCHING CLOUD...';

    try {
      let useSearch = isWebSearchEnabled() && !sessionSearchBlocked;
      let useLowThinking = !sessionThinkingBlocked;

      let res = await callGenerate(model, apiKey, contents, { useSearch, useLowThinking });

      // If 400/403 happens due to google_search or thinkingConfig on this model/tier, auto-retry cleanly
      if (res.status === 400 || res.status === 403) {
        let errMsg = '';
        try {
          const j = await res.clone().json();
          errMsg = String(j?.error?.message || '').toLowerCase();
        } catch (_) {}

        if (useSearch && (errMsg.includes('search') || errMsg.includes('tool') || errMsg.includes('grounding') || res.status === 403)) {
          sessionSearchBlocked = true;
          useSearch = false;
          window.MAX_UI?.addAuditLog('Web search tool unavailable on this key/model — switching to direct Gemini.', 'warn');
          res = await callGenerate(model, apiKey, contents, { useSearch, useLowThinking });
        }

        if (res.status === 400 && useLowThinking) {
          sessionThinkingBlocked = true;
          useLowThinking = false;
          res = await callGenerate(model, apiKey, contents, { useSearch, useLowThinking });
        }
      }

      // If model 404s, auto-detect fastest active Flash model and retry once
      if (res.status === 404) {
        window.MAX_UI?.addAuditLog(`Model "${model}" returned 404 — auto-detecting active model...`, 'warn');
        const detected = await autoDetectModel(apiKey);
        if (detected && detected !== model) {
          model = detected;
          setModel(model);
          res = await callGenerate(model, apiKey, contents, {
            useSearch: isWebSearchEnabled() && !sessionSearchBlocked,
            useLowThinking: !sessionThinkingBlocked
          });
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

      if (cand?.groundingMetadata?.webSearchQueries?.length) {
        window.MAX_UI?.addAuditLog(`Live Google Search grounded (${model}).`, 'safe');
      }

      history.push({ role: 'user', parts: [{ text: cleanText }] });
      history.push({ role: 'model', parts: [{ text: reply }] });
      while (history.length > MAX_HISTORY_TURNS * 2) {
        history.splice(0, 2);
      }

      return reply;
    } catch (err) {
      const msg = err?.name === 'AbortError' ? 'Request timed out (45s)' : `${err?.name || 'Error'}: ${err?.message || 'fetch failed'}`;
      window.MAX_UI?.addAuditLog(`Gemini fetch failed (${msg})`, 'danger');
      return window.MAX_FALLBACK?.getReply(cleanText, 'network_error');
    } finally {
      if (orbLabel && orbLabel.textContent === 'SEARCHING CLOUD...') {
        orbLabel.textContent = prevLabel || 'SYSTEM READY';
      }
    }
  }

  window.MAX_AI = {
    hasKey,
    setApiKey,
    clearApiKey,
    getModel,
    setModel,
    isWebSearchEnabled,
    setWebSearch,
    autoDetectModel,
    clearHistory,
    ask
  };
})();