/* M.A.X. v3.0 — Gemini UI Controller (Sidebar Multi-Chat History + Image Upload + Blue Edge Glow + "MAX" Wake Word) */

(function () {
  'use strict';

  const SESSIONS_KEY = 'MAX_CHAT_SESSIONS_V1';
  const ACTIVE_SESSION_KEY = 'MAX_ACTIVE_SESSION_ID';

  let sessions = [];
  let activeSessionId = '';
  let pendingImageDataUrl = '';
  let pendingImageThumb = '';
  let wakeActive = false;
  let wakeRec = null;

  function loadSessions() {
    try {
      const raw = JSON.parse(localStorage.getItem(SESSIONS_KEY) || '[]');
      sessions = Array.isArray(raw) ? raw : [];
      activeSessionId = localStorage.getItem(ACTIVE_SESSION_KEY) || '';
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
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.slice(0, 30)));
      localStorage.setItem(ACTIVE_SESSION_KEY, activeSessionId);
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
      .slice(-8)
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
    body.textContent = String(text || '');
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
    function hydrateMessages(messages) {
    const session = getActiveSession();
    if (!session || !Array.isArray(messages) || !messages.length) return;
    session.messages = messages.slice(-60).map((m) => ({
    sender: m.sender || 'max',
    text: String(m.text || ''),
    imageThumb: m.imageThumb || ''
    }));
  const firstUser = session.messages.find((m) => m.sender === 'user');
  if (firstUser && session.title === 'New chat') {
    session.title = firstUser.text.trim().slice(0, 34);
  }
  saveSessions();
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

    // Pause wake-word while recording or speaking; auto-resume on idle
    if (wakeActive) {
      if (state === 'idle' || state === 'shield') startWakeListener();
      else pauseWakeListener();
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

  /* ---- Image Upload + Fast Compression (Max 1024px JPEG) ---- */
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
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        pendingImageDataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const tCanvas = document.createElement('canvas');
        const tScale = Math.min(1, 180 / Math.max(img.width, img.height));
        tCanvas.width = Math.round(img.width * tScale);
        tCanvas.height = Math.round(img.height * tScale);
        tCanvas.getContext('2d').drawImage(img, 0, 0, tCanvas.width, tCanvas.height);
        pendingImageThumb = tCanvas.toDataURL('image/jpeg', 0.55);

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

  /* ---- Soft Wake Chime (Web Audio API — Zero External File Needed) ---- */
  function playWakeChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch (_) {}
  }

  /* ---- Hands-Free "MAX" Wake-Word Listener (Lights up Blue Edge Glow!) ---- */
  function pauseWakeListener() {
    if (wakeRec) {
      try { wakeRec.onend = null; wakeRec.abort(); } catch (_) {}
      wakeRec = null;
    }
  }

  function startWakeListener() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec || !wakeActive || wakeRec) return;
    if (window.MAX_VOICE_IN?.isActive?.() || window.MAX_VOICE?.isSpeaking?.()) return;

    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.continuous = true;
    rec.interimResults = true;
    wakeRec = rec;

    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const heard = (e.results[i][0]?.transcript || '').toLowerCase();
        if (/\b(?:max|macs|marks|మాక్స్)\b/.test(heard)) {
          pauseWakeListener();
          playWakeChime();
          setState('listening');
          addAuditLog('Wake word "MAX" detected!', 'safe');
          setTimeout(() => window.MAX_VOICE_IN?.start?.(), 150);
          break;
        }
      }
    };
    rec.onerror = (ev) => {
      wakeRec = null;
      if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
        wakeActive = false;
        const btn = document.getElementById('wake-toggle-btn');
        if (btn) {
          btn.textContent = '🎙️ "MAX" Wake: Off';
          btn.classList.remove('active');
        }
        addAuditLog('Wake listener stopped: microphone permission denied.', 'danger');
      }
    };
    rec.onend = () => {
      wakeRec = null;
      if (wakeActive && !window.MAX_VOICE_IN?.isActive?.() && !window.MAX_VOICE?.isSpeaking?.()) {
        setTimeout(startWakeListener, 600);
      }
    };

    try { rec.start(); } catch (_) { wakeRec = null; }
  }

  function toggleWakeWord(forceState) {
    wakeActive = typeof forceState === 'boolean' ? forceState : !wakeActive;
    if (wakeActive && !(window.SpeechRecognition || window.webkitSpeechRecognition)) {
      wakeActive = false;
      addAuditLog('Web Wake Word not supported in this WebView (use native Android speech).', 'warn');
      return;
    }    
    const btn = document.getElementById('wake-toggle-btn');
    if (btn) {
      btn.textContent = `🎙️ "MAX" Wake: ${wakeActive ? 'On' : 'Off'}`;
      btn.classList.toggle('active', wakeActive);
    }
    if (wakeActive) {
      startWakeListener();
      addAuditLog('Hands-free "MAX" wake listener enabled.', 'safe');
    } else {
      pauseWakeListener();
      addAuditLog('"MAX" wake listener paused.', 'safe');
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    loadSessions();
    renderActiveChat();
    renderHistorySidebar();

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

    // Allow sending image even if text input is empty
    const sendBtn = document.getElementById('send-btn');
    const manualInput = document.getElementById('manual-input');
    sendBtn?.addEventListener(
      'click',
      () => {
        if (pendingImageDataUrl && manualInput && !manualInput.value.trim()) {
          manualInput.value = 'Describe and explain this image clearly.';
        }
      },
      true
    );
    manualInput?.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Enter' && pendingImageDataUrl && !manualInput.value.trim()) {
          manualInput.value = 'Describe and explain this image clearly.';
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
    hydrateMeassages,
    setState,
    addAuditLog,
    createNewSession,
    hasPendingImage: () => Boolean(pendingImageDataUrl),
    consumePendingImage,
    toggleWakeWord
  });
})();