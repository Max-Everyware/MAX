/* =========================================================
   M.A.X. v3.5 — Production Brevo Gmail OTP Auth, Cross-Device
   Cloud KV Sync, Dedicated Profiles & PBKDF2 Vault
   Immune to liquid-glass.css Overrides · Web & APK Ready
   ========================================================= */

(function () {
  'use strict';

  const DEFAULT_PROXY_URL = 'https://max-ai-proxy.purnasekhar948.workers.dev';
  const SESSION_KEY = 'max_auth_session_v1';
  const ACCOUNTS_KEY = 'max_accounts_registry_v2';
  const LOCK_KEY = 'max_auth_lockout_v2';
  const DEVICE_ID_KEY = 'max_device_id_v1';
  const SYNC_USER_KEY = 'MAX_SYNC_USER_ID';
  const LANG_STORAGE_KEY = 'MAX_LANG_CODE';

  const MAX_ATTEMPTS = 5;
  const LOCKOUT_MS = 60 * 1000;

  const PROFILES = [
    { id: 'saral', icon: '🗣️', title: 'Saral Voice', sub: 'Telugu Voice-First · Simple & Clear', lang: 'te-IN' },
    { id: 'scholar', icon: '🎓', title: 'Scholar & Dev', sub: 'Coding · Study · Offline Docs', lang: 'en-IN' },
    { id: 'elder', icon: '❤️', title: 'Care Plus', sub: 'Medicine Alerts · SOS · Scam Shield', lang: 'te-IN' },
    { id: 'merchant', icon: '🏪', title: 'Vyapar', sub: 'Khata Ledger · GST · Reminders', lang: 'te-IN' }
  ];

  let activeMode = 'signup';
  let activeProvider = 'gmail';
  let selectedProfile = 'scholar';
  let otpCooldownTimer = null;
  let isSubmitting = false;

  function getApiBase() {
    const url = window.MAX_AI?.getProxyUrl?.() || DEFAULT_PROXY_URL;
    return String(url).replace(/\/$/, '');
  }

  function safeGet(k) {
    try { return window.localStorage.getItem(k); } catch (_) { return null; }
  }
  function safeSet(k, v) {
    try { window.localStorage.setItem(k, v); return true; } catch (_) { return false; }
  }
  function safeRemove(k) {
    try { window.localStorage.removeItem(k); } catch (_) {}
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function randomHex(bytes = 12) {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint8Array(bytes);
      window.crypto.getRandomValues(arr);
      return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return Math.random().toString(16).slice(2) + Date.now().toString(16);
  }

  function getDeviceSignature() {
    let devId = safeGet(DEVICE_ID_KEY);
    if (!devId) {
      devId = `dev_${randomHex(10)}`;
      safeSet(DEVICE_ID_KEY, devId);
    }
    return devId;
  }

  function loadAccounts() {
    try {
      const raw = safeGet(ACCOUNTS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveAccounts(map) {
    safeSet(ACCOUNTS_KEY, JSON.stringify(map));
  }

  function fastHash(str) {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(16, '0');
  }

  async function sha256Hex(str) {
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
      try {
        const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
      } catch (_) {}
    }
    return fastHash(str) + fastHash(`sha_fb::${str}`);
  }

  async function deriveVaultKey(userId, pin, salt, preferredAlgo = null) {
    const baseMaterial = `max_v35::${userId}::${pin}::${salt}`;
    const canSubtle = Boolean(window.crypto && window.crypto.subtle && window.TextEncoder);
    const usePbkdf2 = preferredAlgo ? preferredAlgo === 'pbkdf2' && canSubtle : canSubtle;

    if (usePbkdf2) {
      try {
        const enc = new TextEncoder();
        const keyMaterial = await window.crypto.subtle.importKey(
          'raw',
          enc.encode(baseMaterial),
          { name: 'PBKDF2' },
          false,
          ['deriveBits']
        );
        const bits = await window.crypto.subtle.deriveBits(
          {
            name: 'PBKDF2',
            salt: enc.encode(`MAX_VAULT_${salt}`),
            iterations: 80000,
            hash: 'SHA-256'
          },
          keyMaterial,
          256
        );
        const hex = Array.from(new Uint8Array(bits))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
          .slice(0, 28);
        return { vaultKey: `u_${userId}_${hex}`, algo: 'pbkdf2' };
      } catch (_) {}
    }

    const fb = fastHash(baseMaterial) + fastHash(`${salt}::${pin}`);
    return { vaultKey: `u_${userId}_${fb.slice(0, 28)}`, algo: 'fallback' };
  }

  function getLockState() {
    try {
      const raw = safeGet(LOCK_KEY);
      return raw ? JSON.parse(raw) : { attempts: 0, lockedUntil: 0 };
    } catch (_) {
      return { attempts: 0, lockedUntil: 0 };
    }
  }

  function recordFailedAttempt() {
    const st = getLockState();
    st.attempts = (st.attempts || 0) + 1;
    if (st.attempts >= MAX_ATTEMPTS) {
      st.lockedUntil = Date.now() + LOCKOUT_MS;
      st.attempts = 0;
      window.MAX_UI?.addAuditLog?.('Security: 5 failed login attempts. Auth locked for 60s.', 'danger');
      window.MAX_UI?.updateRiskScore?.(80, 'HIGH');
    }
    safeSet(LOCK_KEY, JSON.stringify(st));
    return st;
  }

  function clearLockState() {
    safeRemove(LOCK_KEY);
  }

  function isAuthLocked() {
    const st = getLockState();
    return Math.max(0, (st.lockedUntil || 0) - Date.now());
  }

  function normalizeIdentifier(provider, raw) {
    const val = String(raw || '').trim();
    if (provider === 'gmail') {
      const email = val.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
      const safeId = email.replace(/[^a-z0-9]/g, '_');
      return { userId: `gmail_${safeId}`, identifier: email };
    }
    if (provider === 'whatsapp') {
      const digits = val.replace(/\D/g, '');
      const phone = digits.length === 10 ? `91${digits}` : digits;
      if (phone.length < 10 || phone.length > 15) return null;
      return { userId: `wa_${phone}`, identifier: `+${phone}` };
    }
    return null;
  }

  function getSession() {
    try {
      const raw = safeGet(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.vaultKey !== 'string' || !parsed.vaultKey) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function clearTransientChatCache() {
    window.MAX_AI?.clearHistory?.();
    window.MAX_VOICE_IN?.stop?.();
    window.MAX_VOICE?.stop?.();
    window.MAX_UI?.reloadVaultForCurrentUser?.();
  }

  function applySessionToSystem(session) {
    if (!session) return;
    const prof = PROFILES.find((p) => p.id === session.profileType) || PROFILES[1];
    const activeLang = session.lang || prof.lang || 'en-IN';

    const uid = session.uid || `user_${String(session.userId || 'guest').slice(0, 16)}`;
    safeSet(SYNC_USER_KEY, uid);
    safeSet(LANG_STORAGE_KEY, activeLang);
    const languageName = activeLang === 'te-IN' ? 'Telugu' : activeLang === 'hi-IN' ? 'Hindi' : activeLang === 'en-IN' ? 'English' : activeLang;
    window.MAX_AI?.setLanguage?.(languageName, activeLang);

    window.MAX_BRAIN?.setActiveUser?.(session.userId, {
      displayName: session.username,
      profileType: prof.id,
      preferredLang: activeLang
    });

    const pill = document.getElementById('max-account-pill');
    if (pill) {
      pill.innerHTML = `${prof.icon} <span>${escapeHtml(session.username)}</span>`;
      pill.title = `${session.identifier} · ${prof.title}`;
    }

    const footerName = document.querySelector('.footer-name');
    const footerSub = document.querySelector('.footer-sub');
    if (footerName) footerName.textContent = session.username;
    if (footerSub) footerSub.textContent = `${prof.title} · Encrypted Vault`;
  }

  function logout() {
    try {
      const sess = getSession();
      if (sess?.uid) {
        const snapshot = window.MAX_UI?.buildProgressSnapshot?.();
        if (snapshot) safeSet(`MAX_VAULT::${sess.uid}::SETTINGS`, JSON.stringify(snapshot));
      }
    } catch (_) {}
    safeRemove(SESSION_KEY);
    window.MAX_AI?.clearHistory?.();
    window.MAX_VOICE_IN?.stop?.();
    window.MAX_VOICE?.stop?.();
    window.MAX_UI?.reloadVaultForCurrentUser?.();
    open('signup');
  }

  function injectBaseStyles() {
    if (document.getElementById('max-auth-styles')) return;
    const style = document.createElement('style');
    style.id = 'max-auth-styles';
    style.textContent = `
      #max-auth-overlay {
        position: fixed !important;
        inset: 0 !important;
        z-index: 2147483647 !important;
        display: none !important;
        align-items: flex-start !important;
        justify-content: center !important;
        overflow-y: auto !important;
        padding: max(20px, env(safe-area-inset-top)) 16px max(32px, env(safe-area-inset-bottom)) !important;
        background: radial-gradient(circle at 50% 15%, rgba(56, 189, 248, 0.16), rgba(3, 6, 15, 0.96) 68%) !important;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif !important;
        color: #f8fafc !important;
      }
      #max-auth-overlay.is-open { display: flex !important; }
      #max-auth-overlay .auth-card {
        margin: auto !important;
        width: 100% !important;
        max-width: 420px !important;
        padding: 24px 22px !important;
        border-radius: 24px !important;
        background: rgba(11, 17, 32, 0.96) !important;
        border: 1px solid rgba(125, 211, 252, 0.28) !important;
        box-shadow: 0 24px 64px rgba(0, 0, 0, 0.85), inset 0 1px 0 rgba(255, 255, 255, 0.12) !important;
      }
      #max-auth-overlay .auth-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
      #max-auth-overlay .auth-title { font-size: 19px; font-weight: 800; letter-spacing: 0.4px; color: #ffffff; }
      #max-auth-overlay .auth-sub { font-size: 12px; color: #94a3b8; margin-bottom: 14px; line-height: 1.45; }
      #max-auth-overlay .auth-close {
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        background: rgba(255, 255, 255, 0.08) !important;
        border: 1px solid rgba(255, 255, 255, 0.16) !important;
        box-shadow: none !important;
        color: #cbd5e1 !important;
        width: 32px !important;
        height: 32px !important;
        min-width: 32px !important;
        padding: 0 !important;
        border-radius: 50% !important;
        cursor: pointer !important;
      }
      #max-auth-overlay .auth-active-banner {
        padding: 12px;
        margin-bottom: 14px;
        border-radius: 16px;
        background: rgba(56, 189, 248, 0.1);
        border: 1px solid rgba(56, 189, 248, 0.32);
      }
      #max-auth-overlay .auth-active-row {
        display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px;
      }
      #max-auth-overlay .auth-signout-btn {
        padding: 6px 12px !important;
        border-radius: 999px !important;
        border: 1px solid rgba(248, 113, 113, 0.5) !important;
        background: rgba(239, 68, 68, 0.2) !important;
        box-shadow: none !important;
        color: #fca5a5 !important;
        font-size: 11.5px !important;
        font-weight: 700 !important;
        cursor: pointer !important;
      }
      #max-auth-overlay .auth-mode-switch,
      #max-auth-overlay .auth-provider-tabs {
        display: grid; grid-template-columns: 1fr 1fr; gap: 6px;
        padding: 4px; border-radius: 14px;
        background: rgba(255, 255, 255, 0.06); margin-bottom: 12px;
      }
      #max-auth-overlay .auth-tab {
        padding: 9px 10px !important;
        border-radius: 10px !important;
        border: 1px solid transparent !important;
        background: transparent !important;
        box-shadow: none !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
        color: #94a3b8 !important;
        font-weight: 700 !important;
        font-size: 12.5px !important;
        cursor: pointer !important;
      }
      #max-auth-overlay .auth-tab.active {
        background: linear-gradient(135deg, #2563eb, #0284c7) !important;
        border-color: rgba(125, 211, 252, 0.45) !important;
        color: #ffffff !important;
      }
      #max-auth-overlay .auth-field { margin-bottom: 12px; }
      #max-auth-overlay .auth-label {
        display: block; font-size: 11px; font-weight: 700;
        text-transform: uppercase; letter-spacing: 0.6px; color: #94a3b8; margin-bottom: 5px;
      }
      #max-auth-overlay .auth-input {
        width: 100% !important;
        box-sizing: border-box !important;
        padding: 11px 13px !important;
        border-radius: 12px !important;
        border: 1px solid rgba(148, 163, 184, 0.3) !important;
        background: rgba(15, 23, 42, 0.94) !important;
        color: #f8fafc !important;
        font-size: 14px !important;
        outline: none !important;
      }
      #max-auth-overlay .auth-input:focus { border-color: #38bdf8 !important; }
      #max-auth-overlay .otp-row { display: flex; gap: 8px; align-items: center; }
      #max-auth-overlay .otp-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; margin-top: 6px; }
      #max-auth-overlay .otp-box {
        width: 100% !important;
        box-sizing: border-box !important;
        height: 42px !important;
        text-align: center !important;
        font-size: 17px !important;
        font-weight: 800 !important;
        border-radius: 10px !important;
        border: 1px solid rgba(56, 189, 248, 0.35) !important;
        background: rgba(15, 23, 42, 0.96) !important;
        color: #38bdf8 !important;
      }
      #max-auth-overlay .auth-btn-secondary {
        padding: 11px 13px !important;
        border-radius: 12px !important;
        white-space: nowrap !important;
        border: 1px solid rgba(52, 211, 153, 0.5) !important;
        background: rgba(16, 185, 129, 0.18) !important;
        box-shadow: none !important;
        color: #6ee7b7 !important;
        font-weight: 700 !important;
        font-size: 12px !important;
        cursor: pointer !important;
      }
      #max-auth-overlay .auth-btn-secondary:disabled { opacity: 0.55 !important; cursor: not-allowed !important; }
      #max-auth-overlay .profile-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 6px; }
      #max-auth-overlay .profile-choice-card {
        display: block !important;
        width: 100% !important;
        padding: 10px !important;
        border-radius: 13px !important;
        text-align: left !important;
        cursor: pointer !important;
        border: 1px solid rgba(148, 163, 184, 0.24) !important;
        background: rgba(15, 23, 42, 0.85) !important;
        box-shadow: none !important;
        color: #e2e8f0 !important;
      }
      #max-auth-overlay .profile-choice-card.selected {
        border-color: #38bdf8 !important;
        background: rgba(56, 189, 248, 0.2) !important;
        box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.45) !important;
      }
      #max-auth-overlay .profile-choice-card strong { display: block; font-size: 12.5px; margin-top: 2px; color: #ffffff; }
      #max-auth-overlay .profile-choice-card small { display: block; font-size: 10.5px; color: #94a3b8; line-height: 1.3; }
      #max-auth-overlay .auth-btn-primary {
        width: 100% !important;
        padding: 13px !important;
        margin-top: 6px !important;
        border-radius: 14px !important;
        border: 1px solid rgba(125, 211, 252, 0.4) !important;
        background: linear-gradient(135deg, #2563eb, #38bdf8) !important;
        box-shadow: 0 10px 26px rgba(37, 99, 235, 0.35) !important;
        color: #ffffff !important;
        font-size: 14px !important;
        font-weight: 800 !important;
        cursor: pointer !important;
      }
      #max-auth-overlay .auth-btn-primary:disabled { opacity: 0.6 !important; cursor: not-allowed !important; }
      #max-auth-overlay .auth-status-msg {
        margin-top: 10px; padding: 9px 11px; border-radius: 10px;
        font-size: 12px; line-height: 1.45; display: none;
      }
      #max-auth-overlay .auth-status-msg.show { display: block; }
      #max-auth-overlay .auth-status-msg.err { background: rgba(239, 68, 68, 0.16); border: 1px solid rgba(239, 68, 68, 0.45); color: #fca5a5; }
      #max-auth-overlay .auth-status-msg.ok  { background: rgba(16, 185, 129, 0.16); border: 1px solid rgba(16, 185, 129, 0.45); color: #6ee7b7; }
      #max-auth-overlay .auth-status-msg.info { background: rgba(56, 189, 248, 0.15); border: 1px solid rgba(56, 189, 248, 0.4); color: #7dd3fc; }
      #max-auth-overlay .auth-saved-list { margin-top: 14px; padding-top: 12px; border-top: 1px solid rgba(255, 255, 255, 0.1); }
      #max-auth-overlay .auth-saved-chip {
        display: inline-flex !important;
        align-items: center !important;
        gap: 6px !important;
        padding: 6px 11px !important;
        margin: 4px 4px 0 0 !important;
        border-radius: 999px !important;
        background: rgba(255, 255, 255, 0.08) !important;
        border: 1px solid rgba(255, 255, 255, 0.16) !important;
        box-shadow: none !important;
        color: #e2e8f0 !important;
        font-size: 11.5px !important;
        cursor: pointer !important;
      }
      #max-account-pill {
        display: inline-flex !important;
        align-items: center !important;
        gap: 5px !important;
        padding: 5px 11px !important;
        border-radius: 999px !important;
        margin-right: 6px !important;
        border: 1.5px solid rgba(255,255,255,0.82) !important;
        background: var(--glass-lavender-bg) !important;
        color: #241640 !important;
        font-size: 12px !important;
        font-weight: 700 !important;
        cursor: pointer !important;
      }
      body.theme-dark #max-account-pill {
        border-color: rgba(255,255,255,0.36) !important;
        color: #f8fafc !important;
      }
    `;
    style.textContent += `
      #max-auth-overlay {
        background: rgba(235, 224, 216, 0.45) !important;
        backdrop-filter: blur(12px) !important;
        -webkit-backdrop-filter: blur(12px) !important;
        align-items: center !important;
      }
      #max-auth-overlay .auth-card {
        border-radius: 30px !important;
        border: 1.5px solid rgba(255,255,255,0.75) !important;
        background: rgba(255, 252, 248, 0.72) !important;
        box-shadow: 0 28px 64px rgba(84,62,56,0.28), inset 0 2px 2px rgba(255,255,255,0.92) !important;
        color: #1f1a18 !important;
      }
      body.theme-dark #max-auth-overlay .auth-card {
        background: rgba(7, 12, 24, 0.78) !important;
        color: #f4f8ff !important;
        border-color: rgba(255,255,255,0.22) !important;
      }
      #max-auth-overlay .auth-title { color: #1f1a18 !important; }
      body.theme-dark #max-auth-overlay .auth-title { color: #f4f8ff !important; }
      #max-auth-overlay .auth-sub,
      #max-auth-overlay .auth-label { color: rgba(74,58,53,0.72) !important; }
      body.theme-dark #max-auth-overlay .auth-sub,
      body.theme-dark #max-auth-overlay .auth-label { color: rgba(214,229,250,0.72) !important; }
      #max-auth-overlay .auth-active-banner,
      #max-auth-overlay .auth-mode-switch,
      #max-auth-overlay .auth-provider-tabs {
        background: rgba(255,255,255,0.42) !important;
        border: 1px solid rgba(255,255,255,0.68) !important;
      }
      #max-auth-overlay .auth-tab {
        color: rgba(45,36,33,0.72) !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
      }
      #max-auth-overlay .auth-tab.active {
        background: linear-gradient(135deg, rgba(222,212,252,0.92), rgba(196,174,248,0.72)) !important;
        border-color: rgba(255,255,255,0.68) !important;
        color: #1f1a18 !important;
        box-shadow: var(--lavender-caustic-shadow) !important;
      }
      #max-auth-overlay [data-auth-provider="gmail"].active {
        background: linear-gradient(135deg, rgba(218,242,206,0.92), rgba(170,228,168,0.72)) !important;
        box-shadow: var(--mint-caustic-shadow) !important;
      }
      #max-auth-overlay .auth-input,
      #max-auth-overlay .otp-box {
        background: rgba(255,255,255,0.58) !important;
        border: 1px solid rgba(255,255,255,0.82) !important;
        color: #1f1a18 !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
      }
      #max-auth-overlay .profile-choice-card {
        background: rgba(255,255,255,0.38) !important;
        border: 1px solid rgba(255,255,255,0.72) !important;
        color: #1f1a18 !important;
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
      }
      #max-auth-overlay .profile-choice-card.selected {
        background: var(--glass-lavender-bg) !important;
        border-color: rgba(182,134,248,0.7) !important;
        box-shadow: var(--lavender-caustic-shadow) !important;
      }
      #max-auth-overlay .profile-choice-card strong { color: #1f1a18 !important; }
      #max-auth-overlay .auth-btn-primary {
        background: linear-gradient(135deg, #7c83e8, #9c7bf2) !important;
        border: 1px solid rgba(255,255,255,0.72) !important;
        box-shadow: 0 12px 26px rgba(124,131,232,0.32), inset 0 1.5px 1.5px rgba(255,255,255,0.78) !important;
      }
      #max-auth-overlay .auth-btn-secondary {
        background: var(--glass-mint-bg) !important;
        color: #143322 !important;
        border: 1px solid rgba(255,255,255,0.72) !important;
      }
      #max-auth-overlay .auth-signout-btn {
        background: rgba(248, 196, 196, 0.48) !important;
        color: #7f1d1d !important;
        border-color: rgba(255,255,255,0.72) !important;
      }
      #max-auth-overlay .auth-saved-chip {
        background: rgba(255,255,255,0.48) !important;
        color: #1f1a18 !important;
        border-color: rgba(255,255,255,0.72) !important;
      }
      @media (max-width: 480px) {
        #max-auth-overlay { padding: 12px !important; align-items: flex-start !important; }
        #max-auth-overlay .auth-card { max-width: 360px !important; border-radius: 26px !important; margin: 8px auto !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function ensureAuthModal() {
    injectBaseStyles();
    let overlay = document.getElementById('max-auth-overlay');
    if (overlay) return overlay;

    overlay = document.createElement('div');
    overlay.id = 'max-auth-overlay';
    overlay.innerHTML = `
      <div class="auth-card" id="max-auth-card">
        <div class="auth-head">
          <div class="auth-title">🔐 M.A.X. Identity & Vault</div>
          <button type="button" class="auth-close" id="auth-close-btn" title="Close">✕</button>
        </div>
        <div class="auth-sub">Verified Gmail OTP sign-up & sign-in. Every account gets an isolated encrypted vault & dedicated profile.</div>

        <div id="auth-active-banner" class="auth-active-banner" style="display:none;"></div>

        <div class="auth-mode-switch">
          <button type="button" class="auth-tab active" data-auth-mode="signup">Create Account</button>
          <button type="button" class="auth-tab" data-auth-mode="signin">Sign In</button>
        </div>

        <div class="auth-provider-tabs">
          <button type="button" class="auth-tab active" data-auth-provider="gmail">📧 Gmail OTP</button>
          <button type="button" class="auth-tab" data-auth-provider="whatsapp">💬 WhatsApp (Soon)</button>
        </div>

        <form id="max-auth-form" autocomplete="off" novalidate>
          <div class="auth-field" id="auth-name-wrap">
            <label class="auth-label" for="auth-name-input">Full Name</label>
            <input type="text" id="auth-name-input" class="auth-input" placeholder="e.g., Purna / Amma / Ramesh Store" />
          </div>

          <div class="auth-field">
            <label class="auth-label" id="auth-id-label" for="auth-id-input">Gmail Address</label>
            <div class="otp-row">
              <input type="email" id="auth-id-input" class="auth-input" placeholder="name@gmail.com" autocomplete="username" />
              <button type="button" id="auth-send-otp-btn" class="auth-btn-secondary">Send OTP</button>
            </div>
          </div>

          <div class="auth-field" id="auth-otp-section">
            <label class="auth-label" id="auth-otp-label">Enter 6-Digit Gmail OTP</label>
            <div class="otp-grid" id="auth-otp-grid">
              <input type="text" inputmode="numeric" maxlength="1" class="otp-box" />
              <input type="text" inputmode="numeric" maxlength="1" class="otp-box" />
              <input type="text" inputmode="numeric" maxlength="1" class="otp-box" />
              <input type="text" inputmode="numeric" maxlength="1" class="otp-box" />
              <input type="text" inputmode="numeric" maxlength="1" class="otp-box" />
              <input type="text" inputmode="numeric" maxlength="1" class="otp-box" />
            </div>
          </div>

          <div class="auth-field">
            <label class="auth-label" id="auth-pin-label" for="auth-pin-input">Create 4-Digit Vault PIN</label>
            <input type="password" inputmode="numeric" maxlength="4" id="auth-pin-input" class="auth-input" placeholder="••••" autocomplete="current-password" />
          </div>

          <div class="auth-field" id="auth-profile-wrap">
            <label class="auth-label">Select Dedicated Profile</label>
            <div class="profile-grid" id="auth-profile-grid">
              ${PROFILES.map((p) => `
                <button type="button" class="profile-choice-card ${p.id === selectedProfile ? 'selected' : ''}" data-prof-id="${p.id}">
                  <span>${p.icon}</span>
                  <strong>${p.title}</strong>
                  <small>${p.sub}</small>
                </button>
              `).join('')}
            </div>
          </div>

          <button type="submit" id="auth-submit-btn" class="auth-btn-primary">Verify OTP & Create Profile</button>
        </form>

        <div id="auth-status-msg" class="auth-status-msg"></div>
        <div id="auth-saved-accounts" class="auth-saved-list"></div>
      </div>
    `;
    document.body.appendChild(overlay);
    bindModalEvents(overlay);
    return overlay;
  }

  function showStatus(msg, type = 'info') {
    const el = document.getElementById('auth-status-msg');
    const card = document.getElementById('max-auth-card');
    if (!el) return;
    el.textContent = msg;
    el.className = `auth-status-msg show ${type}`;
    if (card) {
      card.classList.remove('is-error', 'is-success');
      if (type === 'err') {
        void card.offsetWidth;
        card.classList.add('is-error');
      } else if (type === 'ok') {
        card.classList.add('is-success');
      }
    }
  }

  function clearStatus() {
    const el = document.getElementById('auth-status-msg');
    if (el) el.className = 'auth-status-msg';
  }

  function updateOtpRequirementUI() {
    const otpSection = document.getElementById('auth-otp-section');
    const sendBtn = document.getElementById('auth-send-otp-btn');
    if (!otpSection || !sendBtn) return;

    if (activeMode === 'signup') {
      sendBtn.style.display = 'inline-block';
      otpSection.style.display = 'block';
      return;
    }

    const rawId = document.getElementById('auth-id-input')?.value;
    const norm = normalizeIdentifier(activeProvider, rawId);
    const acc = norm ? loadAccounts()[norm.userId] : null;
    const isTrusted = Boolean(acc && Array.isArray(acc.trustedDevices) && acc.trustedDevices.includes(getDeviceSignature()));

    sendBtn.style.display = isTrusted ? 'none' : 'inline-block';
    otpSection.style.display = isTrusted ? 'none' : 'block';
  }

  function renderActiveAndSavedState() {
    const current = getSession();
    const closeBtn = document.getElementById('auth-close-btn');
    const banner = document.getElementById('auth-active-banner');
    const savedBox = document.getElementById('auth-saved-accounts');

    if (closeBtn) closeBtn.style.display = current ? 'inline-flex' : 'none';

    if (banner) {
      if (current) {
        banner.style.display = 'block';
        banner.innerHTML = `
          <div class="auth-active-row">
            <div>
              <strong style="font-size:13px;color:#fff;">${escapeHtml(current.username)}</strong>
              <div style="font-size:11px;color:#94a3b8;">${escapeHtml(current.identifier)}</div>
            </div>
            <button type="button" class="auth-signout-btn" id="auth-banner-logout">🚪 Sign Out</button>
          </div>
          <div class="auth-label" style="margin-bottom:4px;">Switch Active Dedicated Profile</div>
          <div class="profile-grid">
            ${PROFILES.map((p) => `
              <button type="button" class="profile-choice-card ${p.id === current.profileType ? 'selected' : ''}" data-live-prof="${p.id}">
                <span>${p.icon}</span>
                <strong>${p.title}</strong>
              </button>
            `).join('')}
          </div>
        `;
        document.getElementById('auth-banner-logout')?.addEventListener('click', logout);
        banner.querySelectorAll('[data-live-prof]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const nextId = btn.dataset.liveProf;
            if (switchProfile(nextId)) {
              renderActiveAndSavedState();
              const prof = PROFILES.find((p) => p.id === nextId);
              showStatus(`Switched active profile to ${prof.title} (${prof.lang}).`, 'ok');
            }
          });
        });
      } else {
        banner.style.display = 'none';
        banner.innerHTML = '';
      }
    }

    if (!savedBox) return;
    const accounts = Object.values(loadAccounts());
    if (!accounts.length) {
      savedBox.innerHTML = '';
      return;
    }

    let html = '<div class="auth-label">Saved Accounts on This Device</div>';
    accounts.forEach((acc) => {
      const prof = PROFILES.find((p) => p.id === acc.profileType) || PROFILES[1];
      html += `<button type="button" class="auth-saved-chip" data-quick-uid="${escapeHtml(acc.userId)}">${prof.icon} ${escapeHtml(acc.username)} (${escapeHtml(acc.identifier)})</button>`;
    });
    savedBox.innerHTML = html;

    savedBox.querySelectorAll('[data-quick-uid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const acc = loadAccounts()[btn.dataset.quickUid];
        if (!acc) return;
        switchMode('signin');
        switchProvider(acc.provider);
        document.getElementById('auth-id-input').value = acc.identifier;
        updateOtpRequirementUI();
        document.getElementById('auth-pin-input').value = '';
        document.getElementById('auth-pin-input').focus();
        showStatus(`Enter 4-digit PIN for ${acc.username}`, 'info');
      });
    });
  }

  function switchMode(mode) {
    activeMode = mode === 'signup' ? 'signup' : 'signin';
    clearStatus();
    document.querySelectorAll('#max-auth-overlay [data-auth-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.authMode === activeMode);
    });
    const isSignUp = activeMode === 'signup';
    document.getElementById('auth-name-wrap').style.display = isSignUp ? 'block' : 'none';
    document.getElementById('auth-profile-wrap').style.display = isSignUp ? 'block' : 'none';
    document.getElementById('auth-pin-label').textContent = isSignUp
      ? 'Create 4-Digit Vault PIN'
      : 'Enter 4-Digit Vault PIN';
    document.getElementById('auth-submit-btn').textContent = isSignUp
      ? 'Verify OTP & Create Profile'
      : 'Unlock Vault & Sign In';
    updateOtpRequirementUI();
  }

  function switchProvider(provider) {
    if (provider === 'whatsapp') {
      showStatus('WhatsApp OTP keys will be added soon. Use Gmail OTP for instant verification!', 'info');
      return;
    }
    activeProvider = 'gmail';
    clearStatus();
    document.querySelectorAll('#max-auth-overlay [data-auth-provider]').forEach((b) => {
      b.classList.toggle('active', b.dataset.authProvider === 'gmail');
    });
    updateOtpRequirementUI();
  }

  async function requestRealOtp() {
    const rawId = document.getElementById('auth-id-input')?.value;
    const norm = normalizeIdentifier('gmail', rawId);
    if (!norm) {
      showStatus('Enter a valid Gmail address (e.g., name@gmail.com).', 'err');
      return;
    }

    if (!navigator.onLine) {
      showStatus('Internet connection required to send Gmail OTP.', 'err');
      return;
    }

    const btn = document.getElementById('auth-send-otp-btn');
    btn.disabled = true;
    btn.textContent = 'Sending...';

    try {
      const res = await fetch(`${getApiBase()}/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gmail',
          userId: norm.userId,
          identifier: norm.identifier
        })
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        btn.disabled = false;
        btn.textContent = 'Send OTP';
        showStatus(data.error || `Could not send OTP (HTTP ${res.status}).`, 'err');
        return;
      }

      document.getElementById('auth-otp-section').style.display = 'block';
      const boxes = Array.from(document.querySelectorAll('#auth-otp-grid .otp-box'));
      boxes.forEach((b) => { b.value = ''; });
      boxes[0]?.focus();

      showStatus(`6-digit OTP sent to ${norm.identifier}. Check your Gmail inbox (or Spam folder).`, 'ok');

      let sec = 30;
      btn.textContent = `${sec}s`;
      clearInterval(otpCooldownTimer);
      otpCooldownTimer = setInterval(() => {
        sec -= 1;
        if (sec <= 0) {
          clearInterval(otpCooldownTimer);
          btn.disabled = false;
          btn.textContent = 'Resend OTP';
        } else {
          btn.textContent = `${sec}s`;
        }
      }, 1000);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Send OTP';
      showStatus(`Network error reaching MAX Cloud Auth: ${err?.message || 'offline'}`, 'err');
    }
  }

  function getEnteredOtp() {
    return Array.from(document.querySelectorAll('#auth-otp-grid .otp-box'))
      .map((i) => i.value.trim())
      .join('');
  }

  function bindModalEvents(overlay) {
    document.getElementById('auth-close-btn')?.addEventListener('click', () => {
      if (getSession()) close();
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay && getSession()) close();
    });

    overlay.querySelectorAll('[data-auth-mode]').forEach((btn) => {
      btn.addEventListener('click', () => switchMode(btn.dataset.authMode));
    });

    overlay.querySelectorAll('[data-auth-provider]').forEach((btn) => {
      btn.addEventListener('click', () => switchProvider(btn.dataset.authProvider));
    });

    overlay.querySelectorAll('[data-prof-id]').forEach((card) => {
      card.addEventListener('click', () => {
        selectedProfile = card.dataset.profId;
        overlay.querySelectorAll('[data-prof-id]').forEach((c) => c.classList.remove('selected'));
        card.classList.add('selected');
      });
    });

    document.getElementById('auth-id-input')?.addEventListener('input', updateOtpRequirementUI);
    document.getElementById('auth-send-otp-btn')?.addEventListener('click', requestRealOtp);

    const otpBoxes = Array.from(overlay.querySelectorAll('#auth-otp-grid .otp-box'));
    otpBoxes.forEach((box, idx) => {
      box.addEventListener('input', () => {
        box.value = box.value.replace(/\D/g, '').slice(0, 1);
        if (box.value) {
          if (otpBoxes[idx + 1]) otpBoxes[idx + 1].focus();
          else document.getElementById('auth-pin-input')?.focus();
        }
      });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !box.value && otpBoxes[idx - 1]) otpBoxes[idx - 1].focus();
      });
      box.addEventListener('paste', (e) => {
        const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
        if (pasted.length === 6) {
          e.preventDefault();
          pasted.split('').forEach((ch, i) => { if (otpBoxes[i]) otpBoxes[i].value = ch; });
          document.getElementById('auth-pin-input')?.focus();
        }
      });
    });

    document.getElementById('max-auth-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (isSubmitting) return;

      const lockRemain = isAuthLocked();
      if (lockRemain > 0) {
        showStatus(`Too many failed attempts. Try again in ${Math.ceil(lockRemain / 1000)}s.`, 'err');
        return;
      }

      const rawId = document.getElementById('auth-id-input').value;
      const norm = normalizeIdentifier('gmail', rawId);
      if (!norm) {
        showStatus('Enter a valid Gmail address.', 'err');
        return;
      }
      const uid = `user_${(await sha256Hex(norm.identifier)).slice(0, 16)}`;

      const pin = (document.getElementById('auth-pin-input').value || '').trim();
      if (!/^\d{4}$/.test(pin)) {
        showStatus('Enter a 4-digit numeric Vault PIN.', 'err');
        return;
      }

      isSubmitting = true;
      const submitBtn = document.getElementById('auth-submit-btn');
      const card = document.getElementById('max-auth-card');
      const prevBtnText = submitBtn?.textContent || '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Verifying...';
      }
      card?.classList.add('is-loading');

      try {
        const accounts = loadAccounts();
        let existing = accounts[norm.userId] || null;
        const deviceSig = getDeviceSignature();
        const prevSession = getSession();

        if (!existing && navigator.onLine) {
          try {
            const lkRes = await fetch(`${getApiBase()}/auth/lookup`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ userId: norm.userId })
            });
            if (lkRes.ok) {
              const lkData = await lkRes.json();
              if (lkData?.ok && lkData.account) {
                existing = lkData.account;
                accounts[norm.userId] = existing;
                saveAccounts(accounts);
              }
            }
          } catch (_) {}
        }

        if (activeMode === 'signup') {
          if (existing) {
            showStatus('Account already exists! Switched to Sign In — enter your 4-digit PIN.', 'info');
            switchMode('signin');
            return;
          }

          const otp = getEnteredOtp();
          if (otp.length !== 6) {
            showStatus('Click "Send OTP" and enter the 6-digit code sent to your Gmail.', 'err');
            return;
          }

          const username = (document.getElementById('auth-name-input').value || '').trim()
            || norm.identifier.split('@')[0];
          const salt = randomHex(12);
          const { vaultKey, algo } = await deriveVaultKey(norm.userId, pin, salt);
          const pinVerifier = await sha256Hex(`VERIFY::${vaultKey}`);
          const profObj = PROFILES.find((p) => p.id === selectedProfile) || PROFILES[1];

          const newAccount = {
            userId: norm.userId,
            provider: 'gmail',
            identifier: norm.identifier,
            username,
            profileType: profObj.id,
            lang: profObj.lang,
            salt,
            algo,
            pinVerifier,
            trustedDevices: [deviceSig],
            createdAt: Date.now()
          };

          const regRes = await fetch(`${getApiBase()}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: norm.userId, otp, account: newAccount })
          });
          const regData = await regRes.json().catch(() => ({}));
          if (!regRes.ok || !regData.ok) {
            const st = recordFailedAttempt();
            showStatus(regData.error || `OTP verification failed (${MAX_ATTEMPTS - st.attempts} attempts left).`, 'err');
            return;
          }

          accounts[norm.userId] = newAccount;
          saveAccounts(accounts);

          if (!prevSession || prevSession.vaultKey !== vaultKey) clearTransientChatCache();

          const session = {
            userId: norm.userId,
            uid,
            provider: 'gmail',
            identifier: norm.identifier,
            username,
            profileType: profObj.id,
            lang: profObj.lang,
            vaultKey,
            deviceSig,
            loggedInAt: Date.now()
          };
          safeSet(SESSION_KEY, JSON.stringify(session));
          clearLockState();
          applySessionToSystem(session);
          window.MAX_UI?.addAuditLog?.(`Verified & created profile: ${username} (${profObj.title})`, 'safe');
          showStatus(`Verified! Welcome ${username}, your ${profObj.title} vault is ready.`, 'ok');
          setTimeout(() => window.location.reload(), 600);
          return;
        }

        if (!existing) {
          showStatus('No account found for this Gmail. Switched to Create Account!', 'info');
          switchMode('signup');
          return;
        }

        const isTrusted = Array.isArray(existing.trustedDevices) && existing.trustedDevices.includes(deviceSig);
        if (!isTrusted) {
          const otp = getEnteredOtp();
          if (otp.length !== 6) {
            showStatus('New device detected! Click "Send OTP" and enter the 6-digit Gmail code.', 'err');
            return;
          }
          const vRes = await fetch(`${getApiBase()}/auth/verify-otp`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: norm.userId, otp, deviceSig })
          });
          const vData = await vRes.json().catch(() => ({}));
          if (!vRes.ok || !vData.ok) {
            const st = recordFailedAttempt();
            showStatus(vData.error || `Invalid OTP (${MAX_ATTEMPTS - st.attempts} attempts left).`, 'err');
            return;
          }
        }

        const { vaultKey } = await deriveVaultKey(norm.userId, pin, existing.salt, existing.algo);
        const candidateVerifier = await sha256Hex(`VERIFY::${vaultKey}`);
        if (candidateVerifier !== existing.pinVerifier) {
          const st = recordFailedAttempt();
          showStatus(`Incorrect 4-digit PIN. (${MAX_ATTEMPTS - st.attempts} attempts remaining)`, 'err');
          return;
        }

        if (!Array.isArray(existing.trustedDevices)) existing.trustedDevices = [];
        if (!existing.trustedDevices.includes(deviceSig)) {
          existing.trustedDevices.push(deviceSig);
          accounts[norm.userId] = existing;
          saveAccounts(accounts);
        }

        if (!prevSession || prevSession.vaultKey !== vaultKey) clearTransientChatCache();

        const session = {
          userId: existing.userId,
          uid,
          provider: existing.provider,
          identifier: existing.identifier,
          username: existing.username,
          profileType: existing.profileType,
          lang: existing.lang,
          vaultKey,
          deviceSig,
          loggedInAt: Date.now()
        };
        safeSet(SESSION_KEY, JSON.stringify(session));
        clearLockState();
        applySessionToSystem(session);
        window.MAX_UI?.addAuditLog?.(`Signed in: ${existing.username}`, 'safe');
        showStatus(`Vault unlocked. Welcome back, ${existing.username}!`, 'ok');
        setTimeout(() => window.location.reload(), 550);
      } catch (err) {
        showStatus(`Auth error: ${err?.message || 'Check internet connection'}`, 'err');
      } finally {
        isSubmitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = prevBtnText;
        }
        card?.classList.remove('is-loading');
      }
    });
  }

  function open(mode = 'signin') {
    const overlay = ensureAuthModal();
    switchMode(mode);
    renderActiveAndSavedState();
    overlay.classList.add('is-open');
  }

  function close() {
    const overlay = document.getElementById('max-auth-overlay');
    if (overlay) overlay.classList.remove('is-open');
  }

  function switchProfile(profileType) {
    const prof = PROFILES.find((p) => p.id === profileType);
    const sess = getSession();
    if (!prof || !sess) return false;
    sess.profileType = prof.id;
    sess.lang = prof.lang;
    safeSet(SESSION_KEY, JSON.stringify(sess));

    const accounts = loadAccounts();
    if (accounts[sess.userId]) {
      accounts[sess.userId].profileType = prof.id;
      accounts[sess.userId].lang = prof.lang;
      saveAccounts(accounts);
    }
    applySessionToSystem(sess);
    return true;
  }

  function mountAccountPill() {
    const topRight = document.querySelector('.topbar-right');
    if (!topRight || document.getElementById('max-account-pill')) return;
    injectBaseStyles();
    const pill = document.createElement('button');
    pill.id = 'max-account-pill';
    pill.type = 'button';
    pill.innerHTML = '👤 <span>Sign In</span>';
    pill.addEventListener('click', () => open(getSession() ? 'signin' : 'signup'));
    topRight.prepend(pill);

    const existing = getSession();
    if (existing) applySessionToSystem(existing);
  }

  window.MAX_AUTH = Object.freeze({
    getSession,
    getUser: () => {
      const sess = getSession();
      return sess ? { id: sess.uid || sess.userId, uid: sess.uid || sess.userId, name: sess.username, email: sess.identifier } : { id: 'guest_local', uid: 'guest_local', name: 'User', email: '' };
    },
    getUsername: () => getSession()?.username || 'guest',
    getUserId: () => getSession()?.uid || 'guest_local',
    getVaultKey: () => getSession()?.vaultKey || null,
    getProfileType: () => getSession()?.profileType || 'scholar',
    isLoggedIn: () => Boolean(getSession()?.vaultKey),
    isAuthenticated: () => Boolean(getSession()?.vaultKey),
    getProfiles: () => PROFILES.slice(),
    switchProfile,
    open,
    openModal: open,
    close,
    logout,
    async verifyStepUp(pin) {
      const sess = getSession();
      if (!sess) return false;
      const acc = loadAccounts()[sess.userId];
      if (!acc) return false;
      const { vaultKey } = await deriveVaultKey(sess.userId, String(pin || '').trim(), acc.salt, acc.algo);
      return (await sha256Hex(`VERIFY::${vaultKey}`)) === acc.pinVerifier;
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      mountAccountPill();
      if (!window.MAX_AUTH.isLoggedIn()) open('signup');
    }, { once: true });
  } else {
    mountAccountPill();
    if (!window.MAX_AUTH.isLoggedIn()) open('signup');
  }
})();
