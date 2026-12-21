/* M.A.X. v3.0 — Shield Theme, Lockdown Overlay, Liquid Glass Voice HUD & Zero-Delay TTS */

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
      window.MAX_UI?.toggleLockdown?.(false);
    });

    return overlay;
  }

  window.MAX_UI = Object.assign(window.MAX_UI || {}, {
    setShieldMode(active) {
      isShieldOn = Boolean(active);
      document.body.classList.toggle('shield-active', isShieldOn);
    },

    updateRiskScore(score, level) {
      const upper = String(level || 'LOW').toUpperCase();
      const badge = $('risk-badge') || $('shield-risk-badge');
      if (badge) badge.textContent = `${upper} (${Number(score) || 0})`;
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

  // Live Apple Liquid Glass Voice Signal HUD (Listening / Thinking / Speaking)
  function initVoiceHud() {
    if (document.getElementById('max-voice-hud')) return;

    const style = document.createElement('style');
    style.textContent = `
      #max-voice-hud {
        position: fixed; top: 72px; left: 50%;
        transform: translateX(-50%) translateY(-14px) scale(0.94);
        z-index: 9500; display: flex; align-items: center; gap: 10px;
        padding: 8px 16px; border-radius: 999px;
        background: rgba(12, 16, 28, 0.76);
        backdrop-filter: blur(20px) saturate(180%);
        -webkit-backdrop-filter: blur(20px) saturate(180%);
        border: 1px solid rgba(255, 255, 255, 0.16);
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.15);
        color: #f8fafc; font-size: 13px; font-weight: 600; letter-spacing: 0.3px;
        opacity: 0; pointer-events: none;
        transition: all 0.25s cubic-bezier(0.22, 1, 0.36, 1);
      }
      #max-voice-hud.visible {
        opacity: 1; pointer-events: auto;
        transform: translateX(-50%) translateY(0) scale(1);
      }
      .vhud-dot { width: 9px; height: 9px; border-radius: 50%; background: #38bdf8; box-shadow: 0 0 10px currentColor; }
      .vhud-bars { display: flex; align-items: center; gap: 3px; height: 14px; }
      .vhud-bars span { width: 3px; height: 5px; border-radius: 3px; background: currentColor; animation: vhudWave 0.9s ease-in-out infinite; }
      .vhud-bars span:nth-child(2) { animation-delay: 0.15s; }
      .vhud-bars span:nth-child(3) { animation-delay: 0.3s; }
      .vhud-bars span:nth-child(4) { animation-delay: 0.45s; }
      #max-voice-hud[data-mode="listening"] { border-color: rgba(248, 113, 113, 0.55); color: #fca5a5; }
      #max-voice-hud[data-mode="listening"] .vhud-dot { background: #ef4444; color: #ef4444; }
      #max-voice-hud[data-mode="thinking"]  { border-color: rgba(56, 189, 248, 0.55); color: #7dd3fc; }
      #max-voice-hud[data-mode="thinking"] .vhud-dot  { background: #38bdf8; color: #38bdf8; }
      #max-voice-hud[data-mode="speaking"]  { border-color: rgba(52, 211, 153, 0.55); color: #6ee7b7; }
      #max-voice-hud[data-mode="speaking"] .vhud-dot  { background: #10b981; color: #10b981; }
      @keyframes vhudWave { 0%, 100% { height: 4px; opacity: 0.5; } 50% { height: 14px; opacity: 1; } }
    `;
    document.head.appendChild(style);

    const hud = document.createElement('div');
    hud.id = 'max-voice-hud';
    hud.innerHTML = `<span class="vhud-dot"></span><span id="vhud-label">Listening...</span><span class="vhud-bars"><span></span><span></span><span></span><span></span></span>`;
    document.body.appendChild(hud);

    const labelEl = document.getElementById('vhud-label');
    const updateHud = (state) => {
      const s = String(state || 'idle').toLowerCase();
      if (s === 'listening') {
        hud.dataset.mode = 'listening'; labelEl.textContent = 'Listening...'; hud.classList.add('visible');
      } else if (s === 'thinking' || s === 'processing') {
        hud.dataset.mode = 'thinking'; labelEl.textContent = 'Thinking...'; hud.classList.add('visible');
      } else if (s === 'speaking') {
        hud.dataset.mode = 'speaking'; labelEl.textContent = 'Speaking...'; hud.classList.add('visible');
      } else {
        hud.classList.remove('visible');
      }
    };

    window.MAX_VOICE_HUD = { set: updateHud };

    const attachHook = () => {
      if (window.MAX_UI && typeof window.MAX_UI.setState === 'function' && !window.MAX_UI.__hudHooked) {
        const orig = window.MAX_UI.setState.bind(window.MAX_UI);
        window.MAX_UI.setState = function (state, ...rest) {
          updateHud(state);
          return orig(state, ...rest);
        };
        window.MAX_UI.__hudHooked = true;
      }
    };
    attachHook();
    setTimeout(attachHook, 800);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initVoiceHud);
  } else {
    initVoiceHud();
  }

  // Zero-Delay TTS synced with Voice HUD
  window.MAX_VOICE = Object.assign(window.MAX_VOICE || {}, {
    speak(text) {
      if (isLocked || !('speechSynthesis' in window)) return;
      const clean = String(text || '').replace(/[*#_`~>]/g, ' ').trim();
      if (!clean) return;
      speechToken += 1;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = window.MAX_VOICE_IN?.getLang?.() || 'en-IN';
        utter.rate = 1.06;
        utter.onstart = () => window.MAX_VOICE_HUD?.set?.('speaking');
        utter.onend = () => window.MAX_VOICE_HUD?.set?.('idle');
        utter.onerror = () => window.MAX_VOICE_HUD?.set?.('idle');
        window.speechSynthesis.speak(utter);
      } catch (_) {
        window.MAX_VOICE_HUD?.set?.('idle');
      }
    },
    stop() {
      speechToken += 1;
      window.MAX_VOICE_HUD?.set?.('idle');
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
    },
    isSpeaking() {
      return Boolean('speechSynthesis' in window && window.speechSynthesis.speaking);
    }
  });
})();