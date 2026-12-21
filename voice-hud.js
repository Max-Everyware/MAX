/* M.A.X. Liquid Glass Voice Signal HUD (Listening / Thinking / Speaking) */
(function () {
  'use strict';

  if (document.getElementById('max-voice-hud')) return;

  const style = document.createElement('style');
  style.textContent = `
    #max-voice-hud {
      position: fixed;
      top: 72px;
      left: 50%;
      transform: translateX(-50%) translateY(-14px) scale(0.94);
      z-index: 9500;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 16px;
      border-radius: 999px;
      background: rgba(12, 16, 28, 0.72);
      backdrop-filter: blur(20px) saturate(180%);
      -webkit-backdrop-filter: blur(20px) saturate(180%);
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.15);
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: 0.3px;
      opacity: 0;
      pointer-events: none;
      transition: all 0.25s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #max-voice-hud.visible {
      opacity: 1;
      pointer-events: auto;
      transform: translateX(-50%) translateY(0) scale(1);
    }
    .vhud-dot {
      width: 9px; height: 9px; border-radius: 50%;
      background: #38bdf8;
      box-shadow: 0 0 10px currentColor;
    }
    .vhud-bars {
      display: flex; align-items: center; gap: 3px; height: 14px;
    }
    .vhud-bars span {
      width: 3px; height: 5px; border-radius: 3px;
      background: currentColor;
      animation: vhudWave 0.9s ease-in-out infinite;
    }
    .vhud-bars span:nth-child(2) { animation-delay: 0.15s; }
    .vhud-bars span:nth-child(3) { animation-delay: 0.3s; }
    .vhud-bars span:nth-child(4) { animation-delay: 0.45s; }

    #max-voice-hud[data-mode="listening"] { border-color: rgba(248, 113, 113, 0.55); color: #fca5a5; }
    #max-voice-hud[data-mode="listening"] .vhud-dot { background: #ef4444; color: #ef4444; }

    #max-voice-hud[data-mode="thinking"]  { border-color: rgba(56, 189, 248, 0.55); color: #7dd3fc; }
    #max-voice-hud[data-mode="thinking"] .vhud-dot  { background: #38bdf8; color: #38bdf8; }

    #max-voice-hud[data-mode="speaking"]  { border-color: rgba(52, 211, 153, 0.55); color: #6ee7b7; }
    #max-voice-hud[data-mode="speaking"] .vhud-dot  { background: #10b981; color: #10b981; }

    @keyframes vhudWave {
      0%, 100% { height: 4px; opacity: 0.5; }
      50% { height: 14px; opacity: 1; }
    }
  `;
  document.head.appendChild(style);

  const hud = document.createElement('div');
  hud.id = 'max-voice-hud';
  hud.innerHTML = `
    <span class="vhud-dot"></span>
    <span id="vhud-label">Listening...</span>
    <span class="vhud-bars"><span></span><span></span><span></span><span></span></span>
  `;
  document.body.appendChild(hud);

  const labelEl = document.getElementById('vhud-label');

  function updateHud(state) {
    const s = String(state || 'idle').toLowerCase();
    if (s === 'listening') {
      hud.dataset.mode = 'listening';
      labelEl.textContent = 'Listening...';
      hud.classList.add('visible');
    } else if (s === 'thinking' || s === 'processing') {
      hud.dataset.mode = 'thinking';
      labelEl.textContent = 'Thinking...';
      hud.classList.add('visible');
    } else if (s === 'speaking') {
      hud.dataset.mode = 'speaking';
      labelEl.textContent = 'Speaking...';
      hud.classList.add('visible');
    } else {
      hud.classList.remove('visible');
    }
  }

  // Non-destructively hook into MAX_UI.setState
  function attachHook() {
    if (window.MAX_UI && typeof window.MAX_UI.setState === 'function' && !window.MAX_UI.__hudHooked) {
      const orig = window.MAX_UI.setState.bind(window.MAX_UI);
      window.MAX_UI.setState = function (state, ...rest) {
        updateHud(state);
        return orig(state, ...rest);
      };
      window.MAX_UI.__hudHooked = true;
    }
  }

  window.MAX_VOICE_HUD = { set: updateHud };
  attachHook();
  window.addEventListener('DOMContentLoaded', attachHook);
  setTimeout(attachHook, 800);
})();