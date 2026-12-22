/* M.A.X. v6.0 — Structured Markdown UI + Dark Highlight Pills + Self-Healing "MAX" Wake + 4K Low-Mem Controller */

(function () {
  'use strict';

  const LEGACY_SESSIONS_KEY = 'MAX_CHAT_SESSIONS_V1';
  const LEGACY_ACTIVE_SESSION_KEY = 'MAX_ACTIVE_SESSION_ID';
  const THEME_KEY = 'MAX_THEME';
  const isNativeAPK = Boolean(window.Capacitor?.isNativePlatform?.());

  // Non-blocking teammate Auth & Profile extension contract (Tasks #1, #2, #4)
  window.MAX_AUTH = window.MAX_AUTH || {
    getUser: () => ({
      id: localStorage.getItem('MAX_SYNC_USER_ID') || 'default',
      name: 'User',
      email: ''
    }),
    isAuthenticated: () => false
  };

  let sessions = [];
  let activeSessionId = '';
  let pendingImageDataUrl = '';
  let pendingImageThumb = '';
  let inputHandler = null;

  function getCurrentVaultUid() {
    try {
      const session = JSON.parse(localStorage.getItem('max_auth_session_v1') || 'null');
      if (session?.uid) return session.uid;
      if (session?.userId) return `user_${String(session.userId).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16)}`;
    } catch (_) {}
    return 'guest_local';
  }

  function getSessionsKey() {
    return `MAX_VAULT::${getCurrentVaultUid()}::SESSIONS`;
  }

  function getActiveSessionKey() {
    return `MAX_VAULT::${getCurrentVaultUid()}::ACTIVE_SESSION`;
  }

  let wakeActive = false;
  let wakeRec = null;
  let wakeRestartTimer = null;
  let wakeWatchdogTimer = null;
  let wakeTriggeredLock = false;

  const WAKE_REGEX = /\b(?:hey\s+|eh\s+|hi\s+|ok\s+|okay\s+|oye\s+|a\s+)?(?:max|macs|marks|mag|macks|మాక్స్|मैक्स)\b/i;
  const WAKE_COMMAND_REGEX = /^(?:(?:hey|eh|hi|ok|okay|oye|a)\s+)?(?:max|macs|marks|mag|macks|మాక్స్|मैक्स)\s*[,:-]?\s*(.+)$/i;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatInlineMarkdown(escapedLine) {
    return escapedLine
      .replace(/`([^`]+)`/g, '<code class="max-highlight-pill">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
  }

  /* XSS-Safe Structured Markdown Renderer (Headings, Ordered/Bullet Lists, Code Blocks, Dark Highlight Pills) */
  function renderStructuredMarkdown(rawText) {
    const src = String(rawText || '').replace(/\r\n/g, '\n');
    const codeBlocks = [];

    // 1. Extract fenced code blocks safely before escaping
    const withPlaceholders = src.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      const safeLang = escapeHtml(lang || 'code');
      const safeCode = escapeHtml(String(code || '').trimEnd());
      codeBlocks.push(
        `<div class="max-code-block">` +
          `<div class="max-code-head"><span>${safeLang}</span><button type="button" class="max-code-copy">Copy</button></div>` +
          `<pre><code>${safeCode}</code></pre>` +
        `</div>`
      );
      return `\n@@MAX_CODE_BLOCK_${idx}@@\n`;
    });

    const lines = withPlaceholders.split('\n');
    const out = [];
    let listType = ''; // 'ol' | 'ul' | ''

    const closeList = () => {
      if (listType) {
        out.push(`</${listType}>`);
        listType = '';
      }
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();

      if (!trimmed) {
        closeList();
        continue;
      }

      const codeMatch = trimmed.match(/^@@MAX_CODE_BLOCK_(\d+)@@$/);
      if (codeMatch) {
        closeList();
        out.push(codeBlocks[Number(codeMatch[1])] || '');
        continue;
      }

      if (/^#{1}\s+/.test(trimmed)) {
        closeList();
        out.push(`<h1 class="max-h1">${formatInlineMarkdown(escapeHtml(trimmed.replace(/^#\s+/, '')))}</h1>`);
        continue;
      }
      if (/^#{2}\s+/.test(trimmed)) {
        closeList();
        out.push(`<h2 class="max-h2">${formatInlineMarkdown(escapeHtml(trimmed.replace(/^##\s+/, '')))}</h2>`);
        continue;
      }
      if (/^#{3,6}\s+/.test(trimmed)) {
        closeList();
        out.push(`<h3 class="max-h3">${formatInlineMarkdown(escapeHtml(trimmed.replace(/^#{3,6}\s+/, '')))}</h3>`);
        continue;
      }
      if (/^---+$/.test(trimmed)) {
        closeList();
        out.push('<hr class="max-hr" />');
        continue;
      }

      const olMatch = trimmed.match(/^\d+\.\s+(.*)$/);
      if (olMatch) {
        if (listType !== 'ol') {
          closeList();
          out.push('<ol class="max-ol">');
          listType = 'ol';
        }
        out.push(`<li>${formatInlineMarkdown(escapeHtml(olMatch[1]))}</li>`);
        continue;
      }

      const ulMatch = trimmed.match(/^[-*•]\s+(.*)$/);
      if (ulMatch) {
        if (listType !== 'ul') {
          closeList();
          out.push('<ul class="max-ul">');
          listType = 'ul';
        }
        out.push(`<li>${formatInlineMarkdown(escapeHtml(ulMatch[1]))}</li>`);
        continue;
      }

      closeList();
      out.push(`<p class="max-p">${formatInlineMarkdown(escapeHtml(trimmed))}</p>`);
    }

    closeList();
    return out.join('');
  }

  /* ---- Multi-Session Chat History ---- */
  function loadSessions() {
    try {
      const uid = getCurrentVaultUid();
      let raw = localStorage.getItem(getSessionsKey());
      if (!raw && uid === 'guest_local') {
        const legacy = localStorage.getItem(LEGACY_SESSIONS_KEY);
        if (legacy) {
          localStorage.setItem(getSessionsKey(), legacy);
          localStorage.removeItem(LEGACY_SESSIONS_KEY);
        }
        raw = localStorage.getItem(getSessionsKey());
        const legacyActive = localStorage.getItem(LEGACY_ACTIVE_SESSION_KEY);
        if (legacyActive) {
          localStorage.setItem(getActiveSessionKey(), legacyActive);
          localStorage.removeItem(LEGACY_ACTIVE_SESSION_KEY);
        }
      }
      const parsed = JSON.parse(raw || '[]');
      sessions = Array.isArray(parsed) ? parsed : [];
      activeSessionId = localStorage.getItem(getActiveSessionKey()) || '';
    } catch (_) {
      sessions = [];
      activeSessionId = '';
    }
    if (!sessions.length) {
      createNewSession(false);
    } else if (!sessions.some((s) => s.id === activeSessionId)) {
      activeSessionId = sessions[0].id;
    }
  }

  function saveSessions() {
    try {
      localStorage.setItem(getSessionsKey(), JSON.stringify(sessions.slice(0, 100)));
      localStorage.setItem(getActiveSessionKey(), activeSessionId);
    } catch (_) {}
  }

  function getActiveSession() {
    return sessions.find((s) => s.id === activeSessionId) || sessions[0];
  }

  function createNewSession(renderNow = true) {
    const id = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const session = { id, title: 'New chat', messages: [], updatedAt: Date.now() };
    sessions.unshift(session);
    activeSessionId = id;
    saveSessions();
    window.MAX_AI?.clearHistory?.();
    if (renderNow) {
      renderActiveChat();
      renderHistorySidebar();
    }
  }

  function switchSession(id) {
    if (!sessions.some((s) => s.id === id)) return;
    activeSessionId = id;
    saveSessions();
    const s = getActiveSession();
    const hist = (s.messages || [])
      .filter((m) => m.sender === 'user' || m.sender === 'max')
      .slice(-10)
      .map((m) => ({ role: m.sender === 'user' ? 'user' : 'assistant', text: m.text }));
    window.MAX_AI?.setHistory?.(hist);
    renderActiveChat();
    renderHistorySidebar();
    document.getElementById('sidebar')?.classList.remove('open');
  }

  function deleteSession(id) {
    sessions = sessions.filter((s) => s.id !== id);
    if (!sessions.length) {
      createNewSession(true);
      return;
    }
    if (activeSessionId === id) activeSessionId = sessions[0].id;
    saveSessions();
    renderActiveChat();
    renderHistorySidebar();
  }

  function renderHistorySidebar() {
    const list = document.getElementById('chat-history-list');
    if (!list) return;
    list.innerHTML = '';

    sessions.forEach((s) => {
      const row = document.createElement('div');
      row.className = `history-item${s.id === activeSessionId ? ' active' : ''}`;

      const title = document.createElement('span');
      title.className = 'history-title';
      title.textContent = s.title || 'New chat';

      const del = document.createElement('button');
      del.className = 'history-del';
      del.type = 'button';
      del.title = 'Delete chat';
      del.textContent = '✕';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        deleteSession(s.id);
      });

      row.appendChild(title);
      row.appendChild(del);
      row.addEventListener('click', () => switchSession(s.id));
      list.appendChild(row);
    });
  }

  function appendBubbleDOM(sender, text, imageThumb) {
    const log = document.getElementById('chat-log');
    const hero = document.getElementById('welcome-hero');
    if (!log) return;
    if (hero) hero.classList.add('hidden');

    const row = document.createElement('div');
    row.className = `msg-row ${sender || 'max'}`;

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';

    if (sender !== 'user') {
      const label = document.createElement('div');
      label.className = 'msg-sender';
      label.textContent = sender === 'alert' ? 'MAX SHIELD' : 'MAX';
      bubble.appendChild(label);
    }

    if (imageThumb) {
      const img = document.createElement('img');
      img.className = 'msg-thumb';
      img.src = imageThumb;
      img.alt = 'Uploaded image';
      bubble.appendChild(img);
    }

    const body = document.createElement('div');
    if (sender === 'user') {
      body.className = 'msg-user-text';
      body.textContent = String(text || '');
    } else {
      body.className = 'msg-rich-body';
      body.innerHTML = renderStructuredMarkdown(text);
    }
    bubble.appendChild(body);

    row.appendChild(bubble);
    log.appendChild(row);

    const stage = log.parentElement;
    if (stage) stage.scrollTop = stage.scrollHeight;
  }

  function renderActiveChat() {
    const log = document.getElementById('chat-log');
    const hero = document.getElementById('welcome-hero');
    const session = getActiveSession();
    if (!log) return;
    log.innerHTML = '';

    if (!session || !session.messages.length) {
      if (hero) hero.classList.remove('hidden');
      return;
    }

    if (hero) hero.classList.add('hidden');
    session.messages.forEach((m) => appendBubbleDOM(m.sender, m.text, m.imageThumb));
  }

  function hydrateMessages(messagesArray) {
    if (!Array.isArray(messagesArray)) return;
    const session = getActiveSession();
    if (!session) return;
    session.messages = messagesArray.map((m) => ({
      sender: m.sender === 'user' || m.role === 'user' ? 'user' : (m.sender || 'max'),
      text: String(m.text || m.content || ''),
      imageThumb: m.imageThumb || ''
    }));
    saveSessions();
    renderActiveChat();
    renderHistorySidebar();
  }

  function reloadVaultForCurrentUser() {
    window.MAX_AI?.clearHistory?.();
    pendingImageDataUrl = '';
    pendingImageThumb = '';
    document.getElementById('chat-log')?.replaceChildren();
    document.getElementById('manual-input') && (document.getElementById('manual-input').value = '');
    loadSessions();
    renderActiveChat();
    renderHistorySidebar();
  }

  function addMessage(sender, text) {
    if (!text) return;
    const thumb = sender === 'user' ? pendingImageThumb : '';
    if (sender === 'user' && pendingImageThumb) pendingImageThumb = '';

    appendBubbleDOM(sender, text, thumb);

    const session = getActiveSession();
    if (session) {
      session.messages.push({ sender: sender || 'max', text: String(text), imageThumb: thumb || '' });
      if (session.messages.length > 60) session.messages.splice(0, session.messages.length - 60);
      if (sender === 'user' && session.title === 'New chat') {
        session.title = String(text).trim().slice(0, 34);
      }
      session.updatedAt = Date.now();
      saveSessions();
      renderHistorySidebar();
    }
  }

  function addThinkingIndicator() {
    const log = document.getElementById('chat-log');
    if (!log) return null;
    const hero = document.getElementById('welcome-hero');
    if (hero) hero.classList.add('hidden');
    const row = document.createElement('div');
    row.id = 'max-thinking-indicator';
    row.className = 'msg-row max';
    row.innerHTML = '<div class="msg-bubble thinking-bubble"><div class="msg-sender">MAX</div><div class="thinking-dots"><span></span><span></span><span></span></div></div>';
    log.appendChild(row);
    const stage = log.parentElement;
    if (stage) stage.scrollTop = stage.scrollHeight;
    return row;
  }

  function removeThinkingIndicator() {
    document.getElementById('max-thinking-indicator')?.remove();
  }

  async function sendInput(rawText, source = 'text') {
    const text = String(rawText || '').trim();
    if (!text) return;
    const input = document.getElementById('manual-input');
    if (input) input.value = '';
    document.getElementById('max-live-voice-hud')?.classList.add('hidden');
    addMessage('user', text);
    try {
      if (typeof inputHandler === 'function') await inputHandler(text, source);
    } catch (error) {
      removeThinkingIndicator();
      addAuditLog(`Input dispatch failed: ${error?.message || error}`, 'danger');
      try {
        const reply = await window.MAX_AI?.ask?.(text);
        addMessage('max', reply || 'I could not complete that request. Please try again.');
      } catch (fallbackError) {
        addAuditLog(`AI fallback failed: ${fallbackError?.message || fallbackError}`, 'danger');
        addMessage('max', 'I could not reach the assistant service. Please try again.');
      }
    }
  }

  function setState(state) {
    const glow = document.getElementById('max-edge-glow');
    const micBtn = document.getElementById('mic-btn');
    const stopBtn = document.getElementById('stop-btn');
    const label = document.getElementById('orb-label');

    if (glow) {
      glow.classList.remove('edge-listening', 'edge-speaking', 'edge-thinking', 'edge-shield');
      if (state === 'listening') glow.classList.add('edge-listening');
      else if (state === 'speaking') glow.classList.add('edge-speaking');
      else if (state === 'thinking') glow.classList.add('edge-thinking');
      else if (state === 'shield' || window.MAX_SHIELD?.isActive) glow.classList.add('edge-shield');
    }

    micBtn?.classList.toggle('listening', state === 'listening');
    stopBtn?.classList.toggle('hidden', state !== 'listening' && state !== 'speaking');

    if (label && state === 'idle') label.textContent = 'READY';
    if (label && state === 'speaking') label.textContent = 'SPEAKING';
    // Clean wake-word handoff on state transitions
    if (wakeActive && !isNativeAPK) {
      if (state === 'idle' || state === 'shield') {
        scheduleWakeRestart(250);
      } else {
        pauseWakeForMic();
      }
    }
  }

  function addAuditLog(msg, level = 'safe') {
    const box = document.getElementById('audit-log');
    if (!box) return;
    const item = document.createElement('div');
    item.className = `audit-entry ${level}`;
    const time = new Date().toLocaleTimeString([], { hour12: false });
    item.textContent = `[${time}] ${msg}`;
    box.prepend(item);
    while (box.children.length > 40) box.lastChild.remove();
  }

  /* ---- Image Upload + Fast Compression ---- */
  function clearPendingImage() {
    pendingImageDataUrl = '';
    pendingImageThumb = '';
    const bar = document.getElementById('image-preview-bar');
    const input = document.getElementById('image-file-input');
    if (bar) bar.classList.add('hidden');
    if (input) input.value = '';
  }

  function consumePendingImage() {
    const img = pendingImageDataUrl;
    clearPendingImage();
    return img;
  }

  function handleImageSelected(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1024;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

        pendingImageDataUrl = canvas.toDataURL('image/jpeg', 0.82);
        pendingImageThumb = pendingImageDataUrl;

        const bar = document.getElementById('image-preview-bar');
        const thumb = document.getElementById('image-preview-thumb');
        const nameEl = document.getElementById('image-preview-name');
        if (thumb) thumb.src = pendingImageThumb;
        if (nameEl) nameEl.textContent = `${file.name} (ready)`;
        if (bar) bar.classList.remove('hidden');
        addAuditLog(`Image attached: ${file.name}`, 'safe');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  /* ---- Two-Tone Web Audio Wake Chime ---- */
  function playWakeChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(987.77, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.28);
    } catch (_) {}
  }

  /* ---- Self-Healing "MAX" Wake-Up Mode (Web + APK Bridge) ---- */
  function pauseWakeForMic() {
    if (wakeRestartTimer) {
      clearTimeout(wakeRestartTimer);
      wakeRestartTimer = null;
    }
    if (wakeRec) {
      try {
        wakeRec.onend = null;
        wakeRec.onerror = null;
        wakeRec.abort();
      } catch (_) {}
      wakeRec = null;
    }
  }

  function scheduleWakeRestart(delayMs = 250) {
    if (!wakeActive || wakeRec || wakeTriggeredLock) return;
    if (window.MAX_VOICE_IN?.isActive?.() || window.MAX_VOICE?.isSpeaking?.()) return;
    if (wakeRestartTimer) clearTimeout(wakeRestartTimer);
    wakeRestartTimer = setTimeout(() => {
      wakeRestartTimer = null;
      startWakeListener();
    }, delayMs);
  }

  function startWakeListener() {
    if (!wakeActive || wakeRec || wakeTriggeredLock) return;
    if (window.MAX_VOICE_IN?.isActive?.() || window.MAX_VOICE?.isSpeaking?.()) return;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      addAuditLog('Browser SpeechRecognition unavailable for wake mode.', 'warn');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.continuous = true;
    rec.interimResults = true;
    wakeRec = rec;

    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const heard = String(e.results[i][0]?.transcript || '').trim();
        if (WAKE_REGEX.test(heard)) {
          wakeTriggeredLock = true;
          pauseWakeForMic();
          playWakeChime();
          setState('listening');
          addAuditLog(`Wake trigger detected ("${heard}")`, 'safe');

          const commandMatch = heard.match(WAKE_COMMAND_REGEX);
          if (commandMatch && commandMatch[1]?.trim()) {
            setTimeout(() => {
              const input = document.getElementById('manual-input');
              if (input) input.value = '';
              window.MAX_SEND?.(commandMatch[1].trim(), 'wake-word');
              wakeTriggeredLock = false;
            }, 180);
          } else {
            setTimeout(() => {
              wakeTriggeredLock = false;
              window.MAX_VOICE_IN?.start?.();
            }, 180);
          }
          break;
        }
      }
    };

    rec.onerror = (err) => {
      const code = err?.error || '';
      wakeRec = null;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        addAuditLog('Wake-word mic permission denied.', 'danger');
        toggleWakeWord(false);
        return;
      }
      if (wakeActive) scheduleWakeRestart(250);
    };

    rec.onend = () => {
      wakeRec = null;
      if (wakeActive && !wakeTriggeredLock) scheduleWakeRestart(250);
    };

    try {
      rec.start();
    } catch (_) {
      wakeRec = null;
      if (wakeActive) scheduleWakeRestart(250);
    }
  }

  function startWakeWatchdog() {
    if (wakeWatchdogTimer) clearInterval(wakeWatchdogTimer);
    wakeWatchdogTimer = setInterval(() => {
      if (!wakeActive || isNativeAPK || document.hidden) return;
      if (!wakeRec && !wakeTriggeredLock && !window.MAX_VOICE_IN?.isActive?.() && !window.MAX_VOICE?.isSpeaking?.()) {
        startWakeListener();
      }
    }, 4000);
  }

  function stopWakeWatchdog() {
    if (wakeWatchdogTimer) {
      clearInterval(wakeWatchdogTimer);
      wakeWatchdogTimer = null;
    }
  }

  function toggleWakeWord(forceState) {
    wakeActive = typeof forceState === 'boolean' ? forceState : !wakeActive;
    const btn = document.getElementById('wake-toggle-btn');
    if (btn) {
      btn.textContent = `🎙️ "MAX" Wake: ${wakeActive ? 'On' : 'Off'}`;
      btn.classList.toggle('active', wakeActive);
    }

    // Native APK wake bridge if teammate exposes Android ForegroundService hook
    if (isNativeAPK && typeof window.MaxDeviceBridge?.setWakeWordEnabled === 'function') {
      try { window.MaxDeviceBridge.setWakeWordEnabled(wakeActive); } catch (_) {}
      addAuditLog(`Native APK "MAX" Wake ${wakeActive ? 'ENABLED' : 'PAUSED'}.`, 'safe');
      return wakeActive;
    }

    if (wakeActive) {
      startWakeListener();
      startWakeWatchdog();
      addAuditLog('"MAX" Wake Mode ON — say "Hey MAX" or "Eh MAX".', 'safe');
    } else {
      pauseWakeForMic();
      stopWakeWatchdog();
      addAuditLog('"MAX" Wake Mode OFF.', 'warn');
    }
    return wakeActive;
  }

  /* ---- Theme Switcher (Day Aero <-> Night Aero) ---- */
  function applyTheme(themeName) {
    const isDark = themeName === 'dark' || themeName === 'night';
    const normalizedTheme = isDark ? 'night' : 'day';
    if (window.MAX_AERO?.setTheme) window.MAX_AERO.setTheme(normalizedTheme);
    else {
      document.body.classList.toggle('theme-dark', isDark);
      try { localStorage.setItem(THEME_KEY, normalizedTheme); } catch (_) {}
    }
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) {
      btn.textContent = isDark ? '☀️' : '🌙';
      btn.title = isDark ? 'Switch to Day Aero' : 'Switch to Night Aero';
      btn.setAttribute('aria-label', btn.title);
    }
  }

  /* ---- Backward-Compatibility Shims for Teammate / Legacy 1,286-line app.js ---- */
  function attachCompatShims() {
    if (window.MAX_SHIELD) {
      if (!window.MAX_SHIELD.activate) window.MAX_SHIELD.activate = () => window.MAX_SHIELD.setActive(true);
      if (!window.MAX_SHIELD.deactivate) window.MAX_SHIELD.deactivate = () => window.MAX_SHIELD.setActive(false);
      if (!window.MAX_SHIELD.enable) window.MAX_SHIELD.enable = () => window.MAX_SHIELD.setActive(true);
      if (!window.MAX_SHIELD.disable) window.MAX_SHIELD.disable = () => window.MAX_SHIELD.setActive(false);
      if (!window.MAX_SHIELD.scan) window.MAX_SHIELD.scan = (t) => window.MAX_SHIELD.inspectInput(t);
      if (!window.MAX_SHIELD.scanUrl) window.MAX_SHIELD.scanUrl = (t) => window.MAX_SHIELD.inspectInput(t);
      if (!window.MAX_SHIELD.analyze) window.MAX_SHIELD.analyze = (t) => window.MAX_SHIELD.inspectInput(t);
      if (!window.MAX_SHIELD.scrub) window.MAX_SHIELD.scrub = (t) => window.MAX_SHIELD.inspectInput(t).sanitizedText;
    }
    if (window.MAX_VOICE) {
      if (!window.MAX_VOICE.setLanguage) window.MAX_VOICE.setLanguage = (c) => window.MAX_VOICE.setLang(c);
      if (!window.MAX_VOICE.unlock) window.MAX_VOICE.unlock = () => {};
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    attachCompatShims();
    loadSessions();
    renderActiveChat();
    renderHistorySidebar();

    // Load saved theme (default: Warm Cream Fluid Glass)
    const savedTheme = localStorage.getItem(THEME_KEY) || localStorage.getItem('MAX_THEME_V6') || 'day';
    applyTheme(savedTheme);
    document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
      const next = document.body.classList.contains('theme-dark') ? 'day' : 'night';
      applyTheme(next);
    });

    // Low-Memory 4K GPU Saver: pause live background animations when tab/APK is hidden
    document.addEventListener('visibilitychange', () => {
      document.body.classList.toggle('bg-paused', document.hidden);
    });

    // Delegated Copy button for structured code blocks
    document.getElementById('chat-log')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.max-code-copy');
      if (!btn) return;
      const codeEl = btn.closest('.max-code-block')?.querySelector('code');
      if (!codeEl) return;
      navigator.clipboard?.writeText(codeEl.textContent || '').then(() => {
        btn.textContent = 'Copied ✓';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1400);
      }).catch(() => {});
    });

    const sidebar = document.getElementById('sidebar');
    document.getElementById('sidebar-toggle-btn')?.addEventListener('click', () => {
      if (window.innerWidth <= 820) sidebar?.classList.toggle('open');
      else sidebar?.classList.toggle('collapsed');
    });
    document.getElementById('sidebar-close-btn')?.addEventListener('click', () => {
      sidebar?.classList.remove('open');
    });

    document.getElementById('new-chat-btn')?.addEventListener('click', () => {
      createNewSession(true);
      sidebar?.classList.remove('open');
    });

    document.getElementById('logs-toggle-btn')?.addEventListener('click', () => {
      document.getElementById('logs-drawer')?.classList.toggle('hidden');
    });
    document.getElementById('logs-close-btn')?.addEventListener('click', () => {
      document.getElementById('logs-drawer')?.classList.add('hidden');
    });

    document.getElementById('wake-toggle-btn')?.addEventListener('click', () => toggleWakeWord());

    // Image Upload (+) wiring
    const fileInput = document.getElementById('image-file-input');
    document.getElementById('upload-img-btn')?.addEventListener('click', () => fileInput?.click());
    fileInput?.addEventListener('change', (e) => handleImageSelected(e.target.files?.[0]));
    document.getElementById('image-preview-remove')?.addEventListener('click', clearPendingImage);

    // Allow sending attached image with empty text box
    const sendBtn = document.getElementById('send-btn');
    const manualInput = document.getElementById('manual-input');
    sendBtn?.addEventListener(
      'click',
      () => {
        if (pendingImageDataUrl && manualInput && !manualInput.value.trim()) {
          manualInput.value = 'Describe and explain this image in a structured format.';
        }
      },
      true
    );
    manualInput?.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Enter' && pendingImageDataUrl && !manualInput.value.trim()) {
          manualInput.value = 'Describe and explain this image in a structured format.';
        }
      },
      true
    );

    // Quick welcome chips
    document.querySelectorAll('.quick-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const prompt = chip.dataset.prompt || '';
        if (prompt === 'Turn on hand gestures') {
          window.MAX_GESTURES?.toggle?.(true);
          return;
        }
        if (manualInput) {
          manualInput.value = prompt;
          sendBtn?.click();
        }
      });
    });
  });

  window.MAX_UI = Object.assign(window.MAX_UI || {}, {
    addMessage,
    addThinkingIndicator,
    removeThinkingIndicator,
    setInputHandler: (handler) => { inputHandler = typeof handler === 'function' ? handler : null; },
    sendInput,
    setState,
    addAuditLog,
    createNewSession,
    hydrateMessages,
    renderStructuredMarkdown,
    hasPendingImage: () => Boolean(pendingImageDataUrl),
    consumePendingImage,
    toggleWakeWord,
    pauseWakeForMic,
    reloadVaultForCurrentUser,
    getCurrentVaultUid,
    applyTheme
  });

  window.MAX_SEND = sendInput;
})();