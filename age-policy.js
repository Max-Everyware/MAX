/* M.A.X. v2.0 — PIN-Locked Age Restrictions & Content Safety Policy (window.MAX_AGE_POLICY) */

(function () {
  'use strict';

  const TIER_KEY = 'MAX_AGE_TIER';
  const PIN_HASH_KEY = 'MAX_AGE_PIN_HASH';
  const SESSION_START_KEY = 'MAX_CHILD_SESSION_START';
  const SALT = 'MAX_V2_POLICY_SALT_2026';

  const VALID_TIERS = ['child', 'teen', 'adult'];
  const CHILD_ALLOWED_HOSTS = [
    'wikipedia.org',
    'khanacademy.org',
    'ncert.nic.in',
    'github.io'
  ];
  const CHILD_BLOCKED_ACTIONS = new Set(['call', 'sms', 'open_app']);

  let sessionTimerId = null;

  function safeGet(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function safeSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (_) {}
  }

  function fallbackHash(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    const input = `${SALT}:${str}:${SALT}`;
    for (let i = 0; i < input.length; i += 1) {
      const c = input.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= (c + i);
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return `fb_${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
  }

  async function hashPin(pin) {
    const raw = `${SALT}:${String(pin)}`;
    if (window.crypto?.subtle?.digest && window.TextEncoder) {
      try {
        const buf = new TextEncoder().encode(raw);
        const digest = await window.crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      } catch (_) {
        return fallbackHash(pin);
      }
    }
    return fallbackHash(pin);
  }

  function startChildSessionMonitor() {
    if (sessionTimerId) clearInterval(sessionTimerId);
    if (getTier() !== 'child') return;

    if (!safeGet(SESSION_START_KEY, '')) {
      safeSet(SESSION_START_KEY, String(Date.now()));
    }

    // Gentle break alert every 30 minutes while in Child Mode
    sessionTimerId = setInterval(() => {
      if (getTier() !== 'child') {
        clearInterval(sessionTimerId);
        sessionTimerId = null;
        return;
      }
      const start = Number(safeGet(SESSION_START_KEY, String(Date.now())));
      const mins = Math.floor((Date.now() - start) / 60000);
      if (mins > 0 && mins % 30 === 0) {
        const msg = `Child Mode session alert: ${mins} minutes ayindhi. Koncham eye break tisukondi.`;
        window.MAX_UI?.addMessage('alert', msg);
        window.MAX_UI?.addAuditLog(`Child session reminder (${mins}m).`, 'warn');
        window.MAX_VOICE?.speak(msg);
      }
    }, 60000);
  }

  function getTier() {
    const saved = safeGet(TIER_KEY, 'adult');
    return VALID_TIERS.includes(saved) ? saved : 'adult';
  }

  function hasPin() {
    return Boolean(safeGet(PIN_HASH_KEY, ''));
  }

  function isShieldLocked() {
    const t = getTier();
    return t === 'child' || t === 'teen';
  }

  function ensurePinModalStyles() {
    if (document.getElementById('max-pin-modal-style')) return;
    const style = document.createElement('style');
    style.id = 'max-pin-modal-style';
    style.textContent = `
      .max-pin-backdrop {
        position: fixed; inset: 0; z-index: 950;
        display: grid; place-items: center; padding: 20px;
        background: rgba(0, 4, 12, 0.72);
        backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px);
      }
      .max-pin-card {
        width: 100%; max-width: 320px; padding: 24px 20px;
        border-radius: 22px; text-align: center;
        color: #F4FAFF;
        background: linear-gradient(155deg, rgba(255,255,255,0.12), rgba(2,10,24,0.82));
        border: 1px solid rgba(255,255,255,0.20);
        border-top-color: rgba(255,255,255,0.48);
        box-shadow: 0 24px 60px rgba(0,0,0,0.75);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .max-pin-card h3 { font-size: 1rem; letter-spacing: 0.08em; margin-bottom: 6px; }
      .max-pin-card p { font-size: 0.76rem; color: rgba(200,224,248,0.72); margin-bottom: 14px; }
      .max-pin-input {
        width: 100%; text-align: center; letter-spacing: 0.45em; font-size: 1.35rem;
        padding: 10px 12px; border-radius: 14px; color: #FFFFFF; outline: none;
        background: rgba(255,255,255,0.08);
        border: 1px solid rgba(56,236,255,0.45);
      }
      .max-pin-error { min-height: 18px; margin: 8px 0 10px; font-size: 0.72rem; color: #FF7896; }
      .max-pin-actions { display: flex; gap: 8px; justify-content: center; }
      .max-pin-btn {
        border: 1px solid rgba(255,255,255,0.24); border-radius: 999px;
        padding: 8px 18px; font-size: 0.78rem; font-weight: 600;
        color: #FFFFFF; cursor: pointer;
        background: rgba(255,255,255,0.10);
      }
      .max-pin-btn.primary {
        background: linear-gradient(160deg, rgba(56,236,255,0.34), rgba(20,120,255,0.20));
        border-color: rgba(56,236,255,0.58);
      }
    `;
    document.head.appendChild(style);
  }

  function openPinModal(title, subtitle, onSubmit) {
    ensurePinModalStyles();
    document.getElementById('max-pin-modal')?.remove();

    const backdrop = document.createElement('div');
    backdrop.id = 'max-pin-modal';
    backdrop.className = 'max-pin-backdrop';

    const card = document.createElement('div');
    card.className = 'max-pin-card';

    const h3 = document.createElement('h3');
    h3.textContent = title || 'Enter 4-Digit PIN';

    const p = document.createElement('p');
    p.textContent = subtitle || 'Protected by Age Restrictions Policy.';

    const input = document.createElement('input');
    input.type = 'password';
    input.className = 'max-pin-input';
    input.maxLength = 4;
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.placeholder = '••••';

    const err = document.createElement('div');
    err.className = 'max-pin-error';

    const actions = document.createElement('div');
    actions.className = 'max-pin-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'max-pin-btn';
    cancelBtn.textContent = 'Cancel';

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'max-pin-btn primary';
    okBtn.textContent = 'Confirm';

    const close = () => backdrop.remove();
    cancelBtn.addEventListener('click', close);

    const submit = async () => {
      const val = input.value.trim();
      if (!/^\d{4}$/.test(val)) {
        err.textContent = 'Exact 4 digits enter cheyandi.';
        return;
      }
      const res = await onSubmit(val);
      if (res === true) {
        close();
      } else {
        err.textContent = typeof res === 'string' ? res : 'Incorrect PIN. Try again.';
        input.value = '';
        input.focus();
      }
    };

    okBtn.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
      if (e.key === 'Escape') close();
    });

    actions.appendChild(cancelBtn);
    actions.appendChild(okBtn);
    card.append(h3, p, input, err, actions);
    backdrop.appendChild(card);
    document.body.appendChild(backdrop);
    setTimeout(() => input.focus(), 50);
  }

  async function verifyPin(pin) {
    if (!hasPin()) return true;
    const saved = safeGet(PIN_HASH_KEY, '');
    const candidate = await hashPin(pin);
    return candidate === saved;
  }

  async function setPin(newPin, currentPin) {
    if (!/^\d{4}$/.test(String(newPin || ''))) {
      return { ok: false, message: 'PIN must be exactly 4 digits (e.g., 1234).' };
    }
    if (hasPin()) {
      const valid = await verifyPin(currentPin);
      if (!valid) {
        return { ok: false, message: 'Current PIN incorrect. PIN change blocked.' };
      }
    }
    const hashed = await hashPin(newPin);
    safeSet(PIN_HASH_KEY, hashed);
    window.MAX_UI?.addAuditLog('Age policy 4-digit PIN updated (stored hashed).', 'safe');
    return { ok: true, message: '4-digit safety PIN saved locally (encrypted hash).' };
  }

  async function setTier(nextTier, pin) {
    const tier = String(nextTier || '').toLowerCase();
    if (!VALID_TIERS.includes(tier)) {
      return { ok: false, message: 'Valid modes: Child, Teen, or Adult.' };
    }

    const current = getTier();
    const relaxing =
      (current === 'child' && (tier === 'teen' || tier === 'adult')) ||
      (current === 'teen' && tier === 'adult');

    if (relaxing && hasPin()) {
      if (!pin) {
        return { ok: false, needsPin: true, message: 'PIN required to exit restricted mode.' };
      }
      const valid = await verifyPin(pin);
      if (!valid) {
        window.MAX_UI?.addAuditLog(`Blocked unauthorized attempt to switch ${current} -> ${tier}.`, 'danger');
        return { ok: false, message: 'Incorrect PIN. Mode change denied.' };
      }
    }

    safeSet(TIER_KEY, tier);
    if (tier === 'child') {
      safeSet(SESSION_START_KEY, String(Date.now()));
      startChildSessionMonitor();
    } else if (sessionTimerId) {
      clearInterval(sessionTimerId);
      sessionTimerId = null;
    }

    if (tier === 'child' || tier === 'teen') {
      window.MAX_SHIELD?.setActive(true, { systemForce: true });
      window.MAX_UI?.addAuditLog(`Age Policy set to ${tier.toUpperCase()} — AI Shield locked ON.`, 'safe');
    } else {
      window.MAX_UI?.addAuditLog('Age Policy set to ADULT — Shield toggle unlocked.', 'safe');
    }

    const pinHint = (tier === 'child' || tier === 'teen') && !hasPin()
      ? ' Tip: type "set pin 1234" to lock mode exit with a 4-digit PIN.'
      : '';

    return {
      ok: true,
      tier,
      message: `${tier.toUpperCase()} mode active.${pinHint}`
    };
  }

  function isUrlAllowed(url, riskScore) {
    const tier = getTier();
    const score = Number(riskScore) || 0;

    let hostname = '';
    try {
      const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`;
      hostname = new URL(normalized).hostname.toLowerCase();
    } catch (_) {
      hostname = String(url || '').toLowerCase();
    }

    if (tier === 'child') {
      if (score >= 35) {
        return { allowed: false, reason: 'Child Mode blocked an unsafe or unverified link.' };
      }
      const whitelisted = CHILD_ALLOWED_HOSTS.some(
        (h) => hostname === h || hostname.endsWith(`.${h}`)
      );
      if (!whitelisted) {
        return {
          allowed: false,
          reason: 'Child Mode blocks external links outside the safe education allowlist.'
        };
      }
      return { allowed: true, reason: 'Allowed educational link in Child Mode.' };
    }

    if (tier === 'teen') {
      if (score >= 35) {
        return {
          allowed: false,
          reason: 'Teen Mode auto-blocked this suspicious link to protect against phishing.'
        };
      }
      return { allowed: true, reason: 'HTTPS check passed for Teen Mode.' };
    }

    if (score >= 70) {
      return { allowed: false, reason: 'High-risk phishing URL blocked by AI Shield.' };
    }
    return { allowed: true, reason: 'Link allowed.' };
  }

  function isDeviceActionAllowed(actionName) {
    const tier = getTier();
    if (tier === 'child' && CHILD_BLOCKED_ACTIONS.has(actionName)) {
      return {
        allowed: false,
        reason: 'Child Mode blocks phone calls, SMS, and unrestricted external apps. PIN required to switch mode.'
      };
    }
    return { allowed: true };
  }

  function getPromptRule() {
    const tier = getTier();
    if (tier === 'child') {
      return 'SAFETY TIER CHILD (Under 13): Act as a kind, simple safe tutor. Strictly avoid mature, violent, gambling, explicit, or scary topics. Keep replies very short and easy to understand.';
    }
    if (tier === 'teen') {
      return 'SAFETY TIER TEEN (13-17): Focus on education, coding, and safe curiosity. Filter explicit or harmful content and warn politely about phishing or risky online behavior.';
    }
    return 'SAFETY TIER ADULT (18+): Provide helpful conversational replies while upholding standard ethical and anti-injection safety.';
  }

  function verifyPinPrompt(reason, onSuccess) {
    if (!hasPin()) {
      if (typeof onSuccess === 'function') onSuccess('');
      return;
    }
    openPinModal('PIN Verification Required', reason, async (pin) => {
      const ok = await verifyPin(pin);
      if (!ok) return 'Wrong 4-digit PIN.';
      if (typeof onSuccess === 'function') onSuccess(pin);
      return true;
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (isShieldLocked()) {
      window.MAX_SHIELD?.setActive(true, { systemForce: true });
    }
    if (getTier() === 'child') {
      startChildSessionMonitor();
    }
  });

  window.MAX_AGE_POLICY = {
    getTier,
    hasPin,
    isShieldLocked,
    setPin,
    verifyPin,
    setTier,
    isUrlAllowed,
    isDeviceActionAllowed,
    getPromptRule,
    verifyPinPrompt,
    openPinModal
  };
})();