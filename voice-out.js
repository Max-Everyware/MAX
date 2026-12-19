/* M.A.X. v3.0 — Shield Theme, Risk Telemetry, Lockdown Overlay & Base Voice Fallback */

(function () {
  'use strict';

  let isShieldOn = false;
  let isLocked = false;
  let speechToken = 0;

  const $ = (id) => document.getElementById(id);

  function ensureLockdownOverlay() {
    let overlay = $('max-lockdown-overlay');
    if (overlay) return overlay;

    if (!$('max-lockdown-style')) {
      const style = document.createElement('style');
      style.id = 'max-lockdown-style';
      style.textContent = `
        #max-lockdown-overlay {
          position: fixed; inset: 0; z-index: 9999;
          display: grid; place-items: center; padding: 24px;
          background: rgba(4, 6, 12, 0.92);
          backdrop-filter: blur(22px); -webkit-backdrop-filter: blur(22px);
          color: #f8fafc; text-align: center;
        }
        #max-lockdown-overlay.hidden { display: none !important; }
        .max-lock-card {
          max-width: 340px; width: 100%; padding: 26px 22px;
          border-radius: 22px;
          background: rgba(20, 12, 18, 0.9);
          border: 1px solid rgba(239, 68, 68, 0.5);
          box-shadow: 0 20px 60px rgba(239, 68, 68, 0.25);
        }
        .max-lock-card h2 { font-size: 18px; letter-spacing: 1.5px; color: #fca5a5; margin-bottom: 8px; }
        .max-lock-card p { font-size: 13px; color: #cbd5e1; margin-bottom: 18px; line-height: 1.5; }
        .max-unlock-btn {
          padding: 10px 22px; border-radius: 999px; cursor: pointer;
          border: 1px solid rgba(56, 189, 248, 0.55);
          background: linear-gradient(135deg, #2563eb, #38bdf8);
          color: #fff; font-weight: 700; font-size: 13.5px;
        }
      `;
      document.head.appendChild(style);
    }

    overlay = document.createElement('div');
    overlay.id = 'max-lockdown-overlay';
    overlay.className = 'hidden';
    overlay.innerHTML = `
      <div class="max-lock-card">
        <h2>🔒 PANIC LOCKDOWN ACTIVE</h2>
        <p>Mic muted, camera paused, and active session memory cleared for your privacy.</p>
        <button id="max-unlock-btn" class="max-unlock-btn" type="button">Unlock MAX</button>
      </div>
    `;
    document.body.appendChild(overlay);

    $('max-unlock-btn')?.addEventListener('click', () => {
      window.MAX_UI?.toggleLockdown(false);
    });

    return overlay;
  }

  window.MAX_UI = Object.assign(window.MAX_UI || {}, {
    toggleShieldTheme(isActive) {
      isShieldOn = Boolean(isActive);
      document.body.classList.toggle('shield-active', isShieldOn);

      const toggleBtn = $('shield-toggle');
      if (toggleBtn) {
        toggleBtn.classList.toggle('active', isShieldOn);
        toggleBtn.setAttribute('aria-pressed', String(isShieldOn));
        toggleBtn.textContent = `🛡️ Shield: ${isShieldOn ? 'On' : 'Off'}`;
      }

      if (!isLocked && !window.MAX_VOICE?.isSpeaking?.() && !window.MAX_VOICE_IN?.isActive?.()) {
        window.MAX_UI?.setState?.(isShieldOn ? 'shield' : 'idle');
      }
    },

    updateRiskScore(score, level) {
      const safeScore = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
      const upper = String(
        level || (safeScore >= 70 ? 'HIGH' : safeScore >= 35 ? 'MEDIUM' : 'LOW')
      ).toUpperCase();

      const scoreEl = $('risk-score');
      const levelEl = $('risk-level');

      if (scoreEl) scoreEl.textContent = `${safeScore}/100`;
      if (levelEl) {
        levelEl.textContent = upper;
        levelEl.style.color =
          upper === 'HIGH' ? '#fca5a5' : upper === 'MEDIUM' ? '#fde047' : '#86efac';
      }

      document.body.classList.toggle('risk-high', upper === 'HIGH');
    },

    toggleLockdown(locked) {
      isLocked = Boolean(locked);
      const overlay = ensureLockdownOverlay();

      if (isLocked) {
        window.MAX_VOICE_IN?.stop?.();
        window.MAX_VOICE?.stop?.();
        window.MAX_GESTURES?.stop?.();
        window.MAX_UI?.createNewSession?.(true);
        overlay.classList.remove('hidden');
      } else {
        overlay.classList.add('hidden');
        this.updateRiskScore(0, 'LOW');
        window.MAX_UI?.setState?.(isShieldOn ? 'shield' : 'idle');
        window.MAX_UI?.addMessage?.('max', 'System unlocked. Fresh session ready.');
        window.MAX_UI?.addAuditLog?.('Session unlocked after lockdown.', 'safe');
      }
    },

    isLocked: () => isLocked
  });

  // Base fallback TTS (automatically upgraded by app.js installGlobalTTS on load)
  window.MAX_VOICE = Object.assign(window.MAX_VOICE || {}, {
    speak(text) {
      if (isLocked || !('speechSynthesis' in window)) return;
      const clean = String(text || '').replace(/[*#_`~>]/g, ' ').trim();
      if (!clean) return;
      speechToken += 1;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = 'en-IN';
        window.speechSynthesis.speak(utter);
      } catch (_) {}
    },
    stop() {
      speechToken += 1;
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
    },
    isSpeaking() {
      return Boolean('speechSynthesis' in window && window.speechSynthesis.speaking);
    }
  });
})();