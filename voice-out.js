/* M.A.X. — Liquid Canvas Orb, window.MAX_UI, window.MAX_VOICE & Smart Standalone Preview Hooks */

(function () {
  'use strict';

  const MAX_MESSAGES = 60;
  const MAX_AUDIT_ITEMS = 25;

  let isShieldOn = false;
  let isLocked = false;
  let isHighRisk = false;
  let selectedMood = 'study';
  let currentVisualState = 'idle'; // idle | listening | speaking | shield
  let preferredVoice = null;
  let isCurrentlySpeaking = false;
  let speechToken = 0;

  // Standalone preview mic state (only used when Laptop 2's voice-in.js is not loaded yet)
  let previewListening = false;
  let previewRecog = null;

  const $ = (id) => document.getElementById(id);

  const STATE_LABELS = {
    idle: 'SYSTEM READY',
    listening: 'LISTENING...',
    speaking: 'SPEAKING...',
    shield: 'SHIELD ACTIVE'
  };

  function formatTime(date) {
    return date.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
  }

  function cleanTextForSpeech(text) {
    return String(text || '')
      .replace(/[*#_`~>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ===================================================
     Live HTML5 Canvas 2D Harmonic Liquid Orb Renderer
     =================================================== */
  function startOrbCanvas() {
    const canvas = $('orb-canvas');
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');

    const PALETTES = {
      idle:      { p: [60, 238, 255],  s: [46, 125, 255],  amp: 3.5, speed: 0.018 },
      listening: { p: [110, 250, 255], s: [120, 110, 255], amp: 10.5, speed: 0.052 },
      speaking:  { p: [200, 250, 255], s: [0, 210, 255],   amp: 14.0, speed: 0.075 },
      shield:    { p: [48, 255, 174],  s: [0, 198, 169],   amp: 5.5, speed: 0.026 },
      danger:    { p: [255, 95, 125],  s: [255, 178, 60],  amp: 11.0, speed: 0.060 }
    };

    let pr = 60, pg = 238, pb = 255;
    let sr = 46, sg = 125, sb = 255;
    let amp = 3.5;
    let phase = 0;

    // 24 orbital telemetry ticks
    const particles = Array.from({ length: 24 }, (_, i) => ({
      angle: (i / 24) * Math.PI * 2,
      radiusOffset: (i % 3) * 10 + 18,
      speed: (i % 2 === 0 ? 1 : -1) * (0.002 + (i % 4) * 0.0012),
      size: i % 3 === 0 ? 2.8 : 1.7
    }));

    function draw() {
      if (document.hidden) {
        requestAnimationFrame(draw);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const w = Math.round(rect.width * dpr);
        const h = Math.round(rect.height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
      }

      const W = canvas.width;
      const H = canvas.height;
      const cx = W / 2;
      const cy = H / 2;
      const baseR = Math.min(W, H) * 0.28;

      const key = isHighRisk
        ? 'danger'
        : currentVisualState === 'idle' && isShieldOn
        ? 'shield'
        : PALETTES[currentVisualState]
        ? currentVisualState
        : 'idle';

      const target = PALETTES[key];
      const lerp = 0.07;
      pr += (target.p[0] - pr) * lerp;
      pg += (target.p[1] - pg) * lerp;
      pb += (target.p[2] - pb) * lerp;
      sr += (target.s[0] - sr) * lerp;
      sg += (target.s[1] - sg) * lerp;
      sb += (target.s[2] - sb) * lerp;
      amp += (target.amp * (W / 440) - amp) * lerp;
      phase += target.speed;

      ctx.clearRect(0, 0, W, H);

      const pCol = `${Math.round(pr)}, ${Math.round(pg)}, ${Math.round(pb)}`;
      const sCol = `${Math.round(sr)}, ${Math.round(sg)}, ${Math.round(sb)}`;

      // Ambient refractive glow behind core
      const glow = ctx.createRadialGradient(cx, cy, baseR * 0.25, cx, cy, baseR * 1.9);
      glow.addColorStop(0, `rgba(${pCol}, 0.34)`);
      glow.addColorStop(0.55, `rgba(${sCol}, 0.14)`);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Precision outer calibration arcs
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(phase * 0.45);
      ctx.lineWidth = Math.max(1.4, W * 0.005);
      ctx.strokeStyle = `rgba(255, 255, 255, 0.36)`;
      for (let i = 0; i < 3; i++) {
        const start = i * (Math.PI * 2 / 3);
        ctx.beginPath();
        ctx.arc(0, 0, baseR * 1.54, start, start + Math.PI * 0.46);
        ctx.stroke();
      }
      ctx.restore();

      // Secondary counter-rotating dashed telemetry ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-phase * 0.32);
      ctx.setLineDash([W * 0.015, W * 0.024]);
      ctx.lineWidth = Math.max(1, W * 0.0038);
      ctx.strokeStyle = `rgba(${pCol}, 0.48)`;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Twin sinusoidal harmonic liquid wave rings
      for (let layer = 0; layer < 2; layer++) {
        ctx.beginPath();
        const segs = 72;
        const layerAmp = amp * (layer === 0 ? 1 : 0.62);
        const freq = layer === 0 ? 5 : 8;
        const rBase = baseR * (layer === 0 ? 1.12 : 1.0);
        for (let i = 0; i <= segs; i++) {
          const theta = (i / segs) * Math.PI * 2;
          const wave =
            Math.sin(theta * freq + phase * (layer === 0 ? 2.4 : -3.1)) * layerAmp +
            Math.cos(theta * 3 - phase * 1.8) * (layerAmp * 0.42);
          const r = rBase + wave;
          const x = cx + Math.cos(theta) * r;
          const y = cy + Math.sin(theta) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.lineWidth = Math.max(1.5, (layer === 0 ? 2.8 : 1.6) * (W / 440));
        ctx.strokeStyle = layer === 0 ? `rgba(${pCol}, 0.88)` : `rgba(255, 255, 255, 0.56)`;
        ctx.stroke();
      }

      // Orbiting glass telemetry particles
      for (const pt of particles) {
        pt.angle += pt.speed * (currentVisualState === 'speaking' ? 2.6 : currentVisualState === 'listening' ? 1.9 : 1);
        const r = baseR * 1.24 + pt.radiusOffset * (W / 440);
        const x = cx + Math.cos(pt.angle) * r;
        const y = cy + Math.sin(pt.angle) * r;
        ctx.fillStyle = `rgba(255, 255, 255, 0.68)`;
        ctx.beginPath();
        ctx.arc(x, y, pt.size * (W / 440), 0, Math.PI * 2);
        ctx.fill();
      }

      requestAnimationFrame(draw);
    }

    requestAnimationFrame(draw);
  }

  /* ===================================================
     Voice Selection (English / Indian English)
     =================================================== */
  function selectPreferredVoice() {
    if (!('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || !voices.length) return;

    preferredVoice =
      voices.find((v) => /^en[-_]IN/i.test(v.lang)) ||
      voices.find((v) => /^en[-_](GB|US)/i.test(v.lang)) ||
      voices.find((v) => /^en/i.test(v.lang)) ||
      voices[0];
  }

  if ('speechSynthesis' in window) {
    selectPreferredVoice();
    window.speechSynthesis.onvoiceschanged = selectPreferredVoice;
  }

  /* ===================================================
     Public UI Contract (Compatible with Laptop 2 Backend)
     =================================================== */
  window.MAX_UI = {
    setState(state) {
      if (isLocked) return;
      const valid = STATE_LABELS[state] ? state : 'idle';
      currentVisualState = valid;

      const orb = $('orb-status');
      const label = $('orb-label');
      const micBadge = $('mic-status-badge');

      if (orb) orb.className = `orb-core state-${valid}`;
      if (label) {
        label.textContent = valid === 'idle' && isShieldOn ? STATE_LABELS.shield : STATE_LABELS[valid];
      }
      if (micBadge) {
        micBadge.classList.remove('is-active', 'is-muted');
        if (valid === 'listening') {
          micBadge.textContent = 'MIC: ACTIVE';
          micBadge.classList.add('is-active');
        } else {
          micBadge.textContent = 'MIC: STANDBY';
        }
      }
    },

    toggleShieldTheme(isActive) {
      isShieldOn = Boolean(isActive);
      document.body.classList.toggle('shield-active', isShieldOn);

      const toggleBtn = $('shield-toggle');
      if (toggleBtn) {
        toggleBtn.classList.toggle('active', isShieldOn);
        toggleBtn.setAttribute('aria-pressed', String(isShieldOn));
        const txt = toggleBtn.querySelector('.shield-btn-text');
        if (txt) txt.textContent = isShieldOn ? 'Shield On' : 'Shield Off';
      }

      if (!isLocked && !isCurrentlySpeaking) {
        this.setState(isShieldOn ? 'shield' : 'idle');
      }
    },

    addMessage(sender, text) {
      const feed = $('chat-feed');
      if (!feed) return;

      const role = sender === 'user' || sender === 'alert' ? sender : 'max';
      const item = document.createElement('div');
      item.className = `msg msg-${role}`;

      const labelEl = document.createElement('span');
      labelEl.className = 'msg-sender mono';
      labelEl.textContent = role === 'user' ? 'YOU' : role === 'alert' ? 'SHIELD ALERT' : 'M.A.X.';

      const bodyEl = document.createElement('p');
      bodyEl.className = 'msg-text';
      bodyEl.textContent = String(text || '');

      item.appendChild(labelEl);
      item.appendChild(bodyEl);
      feed.appendChild(item);

      while (feed.children.length > MAX_MESSAGES) {
        feed.removeChild(feed.firstElementChild);
      }
      feed.scrollTop = feed.scrollHeight;
    },

    updateRiskScore(score, level) {
      const safeScore = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
      const resolvedLevel =
        level || (safeScore >= 70 ? 'HIGH' : safeScore >= 35 ? 'MEDIUM' : 'LOW');
      const upper = String(resolvedLevel).toUpperCase();
      isHighRisk = upper === 'HIGH';

      const numEl = $('risk-score-value');
      const pillEl = $('risk-level');
      const meterEl = $('risk-meter');

      if (numEl) numEl.textContent = String(safeScore);

      if (pillEl) {
        pillEl.textContent = upper;
        pillEl.className = 'risk-pill';
        if (upper === 'HIGH') pillEl.classList.add('level-high');
        else if (upper === 'MEDIUM') pillEl.classList.add('level-medium');
        else pillEl.classList.add('level-low');
      }

      if (meterEl) {
        meterEl.style.width = `${safeScore}%`;
        meterEl.style.background =
          upper === 'HIGH'
            ? 'linear-gradient(90deg, #FF9933, #FF3D57)'
            : upper === 'MEDIUM'
            ? 'linear-gradient(90deg, #FFD84D, #FF8C1A)'
            : 'linear-gradient(90deg, #00E68A, #3CEEFF)';
      }

      document.body.classList.toggle('risk-high', isHighRisk);
    },

    addAuditLog(message, severity) {
      const list = $('audit-log');
      if (!list) return;

      const sev = severity === 'danger' || severity === 'warn' ? severity : 'safe';
      const li = document.createElement('li');
      li.className = `audit-item audit-${sev}`;

      const timeEl = document.createElement('span');
      timeEl.className = 'audit-time mono';
      timeEl.textContent = formatTime(new Date());

      const msgEl = document.createElement('span');
      msgEl.className = 'audit-msg';
      msgEl.textContent = String(message || '');

      li.appendChild(timeEl);
      li.appendChild(msgEl);
      list.prepend(li);

      while (list.children.length > MAX_AUDIT_ITEMS) {
        list.removeChild(list.lastElementChild);
      }
    },

    toggleLockdown(locked) {
      isLocked = Boolean(locked);
      const overlay = $('lockdown-overlay');
      const micBadge = $('mic-status-badge');
      const feed = $('chat-feed');

      if (isLocked) {
        previewListening = false;
        try { previewRecog?.stop(); } catch (_) {}
        window.MAX_VOICE.stop();
        if (feed) feed.textContent = '';
        if (overlay) overlay.classList.remove('hidden');
        if (micBadge) {
          micBadge.textContent = 'MIC: MUTED';
          micBadge.classList.remove('is-active');
          micBadge.classList.add('is-muted');
        }
      } else {
        if (overlay) overlay.classList.add('hidden');
        this.updateRiskScore(0, 'LOW');
        this.setState(isShieldOn ? 'shield' : 'idle');
        this.addMessage('max', 'System unlocked. Fresh session ready.');
        this.addAuditLog('Session unlocked after lockdown.', 'safe');
      }
    },

    getActiveMood() {
      return selectedMood;
    }
  };

  /* ===================================================
     Public Voice Output Contract (TTS + Barge-in Stop)
     =================================================== */
  window.MAX_VOICE = {
    speak(text, onEndCallback) {
      if (isLocked || !('speechSynthesis' in window)) {
        if (typeof onEndCallback === 'function') onEndCallback();
        return;
      }

      const spoken = cleanTextForSpeech(text);
      if (!spoken) {
        if (typeof onEndCallback === 'function') onEndCallback();
        return;
      }

      speechToken += 1;
      const myToken = speechToken;
      window.speechSynthesis.cancel();

      const utter = new SpeechSynthesisUtterance(spoken);
      if (preferredVoice) {
        utter.voice = preferredVoice;
        utter.lang = preferredVoice.lang;
      } else {
        utter.lang = 'en-IN';
      }
      utter.pitch = 0.96;
      utter.rate = 1.05;

      utter.onstart = () => {
        if (myToken !== speechToken || isLocked) return;
        isCurrentlySpeaking = true;
        window.MAX_UI.setState('speaking');
      };

      const finish = () => {
        if (myToken !== speechToken) return;
        isCurrentlySpeaking = false;
        if (!isLocked) {
          window.MAX_UI.setState(isShieldOn ? 'shield' : 'idle');
        }
        if (typeof onEndCallback === 'function') onEndCallback();
      };

      utter.onend = finish;
      utter.onerror = finish;
      window.speechSynthesis.speak(utter);
    },

    stop() {
      speechToken += 1;
      isCurrentlySpeaking = false;
      previewListening = false;
      try { previewRecog?.stop(); } catch (_) {}
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (!isLocked) {
        window.MAX_UI.setState(isShieldOn ? 'shield' : 'idle');
      }
    },

    isSpeaking() {
      return Boolean(
        isCurrentlySpeaking || ('speechSynthesis' in window && window.speechSynthesis.speaking)
      );
    }
  };

  /* ===================================================
     Smart Standalone Preview Input Handler (active ONLY
     until Laptop 2 merges ai.js / shield.js / app.js)
     =================================================== */
  function handlePreviewCommand(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return;

    window.MAX_UI.addMessage('user', text);
    const lower = text.toLowerCase();

    if (lower.includes('lockdown') || lower.includes('panic')) {
      window.MAX_UI.addAuditLog('Lockdown triggered via command.', 'danger');
      window.MAX_UI.toggleLockdown(true);
      return;
    }

    if (lower.includes('shield on') || lower.includes('activate shield')) {
      window.MAX_UI.toggleShieldTheme(true);
      window.MAX_UI.addAuditLog('AI Shield Mode activated (preview).', 'safe');
      window.MAX_UI.addMessage('max', 'AI Shield Mode active. Session theme shifted to Emerald.');
      window.MAX_VOICE.speak('AI Shield Mode active.');
      return;
    }

    if (lower.includes('shield off') || lower.includes('deactivate shield')) {
      window.MAX_UI.toggleShieldTheme(false);
      window.MAX_UI.addAuditLog('AI Shield Mode deactivated (preview).', 'warn');
      window.MAX_UI.addMessage('max', 'AI Shield Mode turned off.');
      return;
    }

    if (/https?:\/\/|\b\S+\.(test|xyz|com|in)\b/i.test(text)) {
      const risky =
        /^http:\/\//i.test(lower) ||
        /(login|verify|free-prize|claim|password|bank|\.test|\.xyz)/i.test(lower);
      if (risky) {
        window.MAX_UI.updateRiskScore(85, 'HIGH');
        window.MAX_UI.addMessage('alert', `Blocked suspicious URL (preview scan): ${text}`);
        window.MAX_UI.addAuditLog(`Blocked phishing heuristic match: ${text}`, 'danger');
        window.MAX_VOICE.speak('Warning! Suspicious phishing link blocked.');
      } else {
        window.MAX_UI.updateRiskScore(12, 'LOW');
        window.MAX_UI.addMessage('max', `Preview URL check passed (HTTPS): ${text}`);
        window.MAX_UI.addAuditLog(`Safe URL verified: ${text}`, 'safe');
      }
      return;
    }

    if (/(\+91[\s-]?)?[6-9]\d{9}/.test(text)) {
      const scrubbed = text.replace(/(\+91[\s-]?)?[6-9]\d{9}/g, '[REDACTED_PHONE]');
      window.MAX_UI.updateRiskScore(38, 'MEDIUM');
      window.MAX_UI.addMessage('alert', `Privacy Scrubber preview redacted sensitive number: "${scrubbed}"`);
      window.MAX_UI.addAuditLog('Redacted 10-digit mobile number before API call.', 'warn');
      window.MAX_VOICE.speak('Sensitive phone number redacted for your privacy.');
      return;
    }

    const reply = `[${selectedMood.toUpperCase()} PREVIEW] Received: "${text}". Merge Laptop 2 backend (ai.js & app.js) for live Gemini replies.`;
    window.MAX_UI.addMessage('max', reply);
    window.MAX_VOICE.speak(`Got it bro. Running in ${selectedMood} preview mode.`);
  }

  /* ===================================================
     DOM Wiring & Live Telemetry
     =================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    startOrbCanvas();

    // Update runtime status pills cleanly
    const updateRuntimeBadges = () => {
      const runtimeEl = $('runtime-badge');
      const originEl = $('origin-state');
      const netEl = $('net-state');

      if (runtimeEl) {
        const hasBackend = Boolean(window.MAX_AI || window.MAX_SHIELD || window.MAX_VOICE_IN);
        runtimeEl.textContent = hasBackend ? 'BACKEND LINKED' : 'PREVIEW LINK';
      }
      if (originEl) {
        originEl.textContent = location.protocol === 'https:' ? 'HTTPS' : 'LOCAL';
      }
      if (netEl) {
        netEl.textContent = navigator.onLine ? 'ONLINE' : 'OFFLINE';
      }
    };
    updateRuntimeBadges();
    window.addEventListener('online', updateRuntimeBadges);
    window.addEventListener('offline', updateRuntimeBadges);

    // 1. Live Clock
    const clockEl = $('hud-clock');
    const updateClock = () => {
      if (!clockEl) return;
      clockEl.textContent = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    };
    updateClock();
    setInterval(updateClock, 15000);

    // 2. Battery Status API
    const batteryEl = $('hud-battery');
    if (batteryEl && typeof navigator.getBattery === 'function') {
      navigator.getBattery()
        .then((battery) => {
          const render = () => {
            const pct = Math.round(battery.level * 100);
            batteryEl.textContent = `${pct}%${battery.charging ? '+' : ''}`;
          };
          render();
          battery.addEventListener('levelchange', render);
          battery.addEventListener('chargingchange', render);
        })
        .catch(() => { batteryEl.textContent = '--%'; });
    }

    // 3. Visitor Counter
    const countEl = $('visitor-count');
    const plusBtn = $('visitor-plus-btn');
    let visitors = 0;
    try { visitors = Number(localStorage.getItem('max_visitor_count')) || 0; } catch (_) {}
    if (countEl) countEl.textContent = String(visitors);
    if (plusBtn) {
      plusBtn.addEventListener('click', () => {
        visitors += 1;
        if (countEl) countEl.textContent = String(visitors);
        try { localStorage.setItem('max_visitor_count', String(visitors)); } catch (_) {}
      });
    }

    // 4. Mood Selector (always switches glass UI + logs preview feedback when ai.js empty)
    const modeChip = $('active-mode-chip');
    const moodButtons = document.querySelectorAll('#mood-selector .mood-btn');
    moodButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        moodButtons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        selectedMood = btn.dataset.mood || 'study';
        if (modeChip) modeChip.textContent = selectedMood.toUpperCase();
        if (!window.MAX_AI) {
          window.MAX_UI.addAuditLog(`Persona switched to ${selectedMood.toUpperCase()} mode.`, 'safe');
          window.MAX_UI.addMessage('max', `${selectedMood.toUpperCase()} mode selected.`);
        }
      });
    });

    // 5. Stop Voice, Unlock, Quick Lock & Clear Chat
    $('stop-voice-btn')?.addEventListener('click', () => window.MAX_VOICE.stop());
    $('unlock-btn')?.addEventListener('click', () => {
      if (isLocked) window.MAX_UI.toggleLockdown(false);
    });
    $('quick-lock-btn')?.addEventListener('click', () => {
      if (window.MAX_SHIELD?.triggerLockdown) window.MAX_SHIELD.triggerLockdown();
      else {
        window.MAX_UI.addAuditLog('Panic lockdown triggered manually.', 'danger');
        window.MAX_UI.toggleLockdown(true);
      }
    });
    $('clear-chat-btn')?.addEventListener('click', () => {
      const feed = $('chat-feed');
      if (feed) feed.textContent = '';
      window.MAX_UI.addMessage('max', 'Stream cleared. Ready for next command.');
    });

    // 6. Shield Toggle (preview fallback only if shield.js isn't loaded yet)
    $('shield-toggle')?.addEventListener('click', () => {
      if (!window.MAX_SHIELD) {
        const next = !isShieldOn;
        window.MAX_UI.toggleShieldTheme(next);
        window.MAX_UI.addAuditLog(
          next ? 'AI Shield theme enabled (preview).' : 'AI Shield theme disabled.',
          next ? 'safe' : 'warn'
        );
      }
    });

    // 7. Talk Button (preview listening ONLY if voice-in.js isn't loaded yet)
    $('mic-btn')?.addEventListener('click', () => {
      if (window.MAX_VOICE_IN) return;
      if (isLocked) return;

      if (previewListening) {
        previewListening = false;
        try { previewRecog?.stop(); } catch (_) {}
        window.MAX_UI.setState(isShieldOn ? 'shield' : 'idle');
        return;
      }

      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        window.MAX_UI.addMessage('alert', 'Browser Speech API unavailable here. Test live voice in Chrome (HTTPS), or type in the command bar.');
        window.MAX_UI.setState('listening');
        setTimeout(() => {
          if (!isCurrentlySpeaking && !isLocked) window.MAX_UI.setState(isShieldOn ? 'shield' : 'idle');
        }, 1600);
        return;
      }

      try {
        previewRecog = new SpeechRec();
        previewRecog.lang = 'en-IN';
        previewRecog.interimResults = false;
        previewRecog.onstart = () => {
          previewListening = true;
          window.MAX_UI.setState('listening');
          window.MAX_UI.addAuditLog('Mic preview active — listening...', 'safe');
        };
        previewRecog.onresult = (ev) => {
          const transcript = ev.results?.[0]?.[0]?.transcript || '';
          if (transcript) handlePreviewCommand(transcript);
        };
        previewRecog.onerror = () => {
          previewListening = false;
          window.MAX_UI.addMessage('alert', 'Mic blocked or unavailable (Brave often blocks Web Speech API — try Chrome).');
          window.MAX_UI.setState(isShieldOn ? 'shield' : 'idle');
        };
        previewRecog.onend = () => {
          previewListening = false;
          if (!isCurrentlySpeaking && !isLocked) {
            window.MAX_UI.setState(isShieldOn ? 'shield' : 'idle');
          }
        };
        previewRecog.start();
      } catch (_) {
        previewListening = false;
        window.MAX_UI.setState(isShieldOn ? 'shield' : 'idle');
      }
    });

    // 8. Manual Input & Send Button (preview mode ONLY when Laptop 2 backend isn't loaded yet)
    const inputEl = $('manual-input');
    const submitPreview = () => {
      if (window.MAX_AI || window.MAX_SHIELD) return;
      const val = inputEl?.value.trim();
      if (!val) return;
      inputEl.value = '';
      handlePreviewCommand(val);
    };
    $('send-btn')?.addEventListener('click', submitPreview);
    inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitPreview();
      }
    });

    // 9. Standalone UI Test Drawer
    const testToggle = $('ui-test-toggle');
    const testDrawer = $('ui-test-drawer');
    if (testToggle && testDrawer) {
      testToggle.addEventListener('click', () => {
        const open = testDrawer.classList.contains('hidden');
        testDrawer.classList.toggle('hidden', !open);
        testToggle.setAttribute('aria-expanded', String(open));
      });

      testDrawer.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-test]');
        if (!btn) return;
        const action = btn.dataset.test;

        if (action === 'idle') {
          window.MAX_UI.updateRiskScore(0, 'LOW');
          window.MAX_UI.setState('idle');
        } else if (action === 'listen') {
          window.MAX_UI.setState('listening');
        } else if (action === 'speak') {
          window.MAX_UI.setState('speaking');
        } else if (action === 'shield') {
          const next = !isShieldOn;
          window.MAX_UI.toggleShieldTheme(next);
          window.MAX_UI.addAuditLog(next ? 'Shield Mode ON — Emerald optics active.' : 'Shield Mode OFF.', 'safe');
        } else if (action === 'risk') {
          window.MAX_UI.updateRiskScore(85, 'HIGH');
          window.MAX_UI.addMessage('alert', 'Blocked phishing URL: http://free-prize-login.verify-account.test');
          window.MAX_UI.addAuditLog('Phishing domain blocked (Risk 85).', 'danger');
        } else if (action === 'scrub') {
          handlePreviewCommand('My contact number is 9876543210');
        } else if (action === 'voice') {
          const line = 'Hello judges! Nenu MAX, Mobile Autonomous eXperience. Security Shield Mode ready ga undhi bro!';
          window.MAX_UI.addMessage('max', line);
          window.MAX_VOICE.speak(line);
        } else if (action === 'lock') {
          window.MAX_UI.toggleLockdown(true);
        }
      });
    }
  });
})();