/* M.A.X. — Frontend UI API (window.MAX_UI) & SpeechSynthesis Engine (window.MAX_VOICE) */

(function () {
  'use strict';

  const MAX_MESSAGES = 60;
  const MAX_AUDIT_ITEMS = 25;

  let isShieldOn = false;
  let isLocked = false;
  let selectedMood = 'study';
  let preferredVoice = null;
  let isCurrentlySpeaking = false;
  let speechToken = 0;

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

  /* Pick clearest English / Indian-English voice once available */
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

  /* Public UI Contract for Backend Team */
  window.MAX_UI = {
    setState(state) {
      if (isLocked) return;
      const valid = STATE_LABELS[state] ? state : 'idle';
      const orb = $('orb-status');
      const label = $('orb-label');
      const micBadge = $('mic-status-badge');

      if (orb) {
        orb.className = `orb-core state-${valid}`;
      }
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
      labelEl.className = 'msg-sender';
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
        meterEl.style.backgroundColor =
          upper === 'HIGH' ? 'var(--danger)' : upper === 'MEDIUM' ? 'var(--warn)' : 'var(--safe)';
      }

      document.body.classList.toggle('risk-high', upper === 'HIGH');
    },

    addAuditLog(message, severity) {
      const list = $('audit-log');
      if (!list) return;

      const sev = severity === 'danger' || severity === 'warn' ? severity : 'safe';
      const li = document.createElement('li');
      li.className = `audit-item audit-${sev}`;

      const timeEl = document.createElement('span');
      timeEl.className = 'audit-time';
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
        this.setState(isShieldOn ? 'shield' : 'idle');
        this.addMessage('max', 'System unlocked. Fresh session ready.');
        this.addAuditLog('Session unlocked after lockdown.', 'safe');
      }
    },

    getActiveMood() {
      return selectedMood;
    }
  };

  /* Public Voice Output Contract (TTS + Barge-in Stop) */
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
      utter.pitch = 0.95;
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

  /* HUD Live Widgets + Safe Standalone Demo Wiring */
  document.addEventListener('DOMContentLoaded', () => {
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

    // 2. Battery Status API (with graceful fallback)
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
        .catch(() => {
          batteryEl.textContent = '--%';
        });
    }

    // 3. Fest Stall Visitor Counter
    const countEl = $('visitor-count');
    const plusBtn = $('visitor-plus-btn');
    let visitors = 0;
    try {
      visitors = Number(localStorage.getItem('max_visitor_count')) || 0;
    } catch (_) {
      visitors = 0;
    }
    if (countEl) countEl.textContent = String(visitors);
    if (plusBtn) {
      plusBtn.addEventListener('click', () => {
        visitors += 1;
        if (countEl) countEl.textContent = String(visitors);
        try {
          localStorage.setItem('max_visitor_count', String(visitors));
        } catch (_) {}
      });
    }

    // 4. Mood Selector UI active state
    const moodButtons = document.querySelectorAll('#mood-selector .mood-btn');
    moodButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        moodButtons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        selectedMood = btn.dataset.mood || 'study';
      });
    });

    // 5. Stop Voice & Unlock always work cleanly
    const stopBtn = $('stop-voice-btn');
    if (stopBtn) stopBtn.addEventListener('click', () => window.MAX_VOICE.stop());

    const unlockBtn = $('unlock-btn');
    if (unlockBtn) {
      unlockBtn.addEventListener('click', () => {
        if (isLocked) window.MAX_UI.toggleLockdown(false);
      });
    }

    // Standalone fallback before Laptop 2 merges shield.js/app.js (avoids double-toggle)
    const shieldBtn = $('shield-toggle');
    if (shieldBtn) {
      shieldBtn.addEventListener('click', () => {
        if (!window.MAX_SHIELD) {
          window.MAX_UI.toggleShieldTheme(!isShieldOn);
          window.MAX_UI.addAuditLog(
            isShieldOn ? 'AI Shield theme enabled (preview).' : 'AI Shield theme disabled.',
            isShieldOn ? 'safe' : 'warn'
          );
        }
      });
    }

    // 6. Unobtrusive UI Test Drawer
    const testToggle = $('ui-test-toggle');
    const testDrawer = $('ui-test-drawer');
    if (testToggle && testDrawer) {
      testToggle.addEventListener('click', () => {
        const willOpen = testDrawer.classList.contains('hidden');
        testDrawer.classList.toggle('hidden', !willOpen);
        testToggle.setAttribute('aria-expanded', String(willOpen));
      });

      testDrawer.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-test]');
        if (!btn) return;
        const action = btn.dataset.test;

        if (action === 'idle') window.MAX_UI.setState('idle');
        else if (action === 'listen') window.MAX_UI.setState('listening');
        else if (action === 'speak') window.MAX_UI.setState('speaking');
        else if (action === 'shield') {
          const next = !isShieldOn;
          window.MAX_UI.toggleShieldTheme(next);
          window.MAX_UI.addAuditLog(
            next ? 'Shield Mode ON — session protection active.' : 'Shield Mode OFF.',
            'safe'
          );
        } else if (action === 'risk') {
          window.MAX_UI.updateRiskScore(85, 'HIGH');
          window.MAX_UI.addMessage('alert', 'Blocked phishing URL: http://free-prize-login.verify-account.test');
          window.MAX_UI.addAuditLog('Blocked suspicious phishing domain (Risk 85).', 'danger');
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