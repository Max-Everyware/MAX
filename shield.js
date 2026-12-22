/* M.A.X. v6.1 — AI Shield Security Engine (Debounced Toggle Sync + PII Scrubber + URL Risk Scorer) */

(function () {
  'use strict';

  const STORAGE_KEY = 'MAX_SHIELD_ACTIVE';
  const TOGGLE_DEBOUNCE_MS = 420;

  const SUSPICIOUS_TLDS = /\.(tk|ml|ga|cf|gq|xyz|top|buzz|click|work|zip|mov|loan|ru)\b/i;
  const PHISHING_KEYWORDS = /(free-?money|claim-?prize|urgent-?kyc|verify-?bank|update-?pan|lottery|otp-?verify|login-?secure|account-?suspend|bit\.ly|tinyurl\.com)/i;
  const URL_REGEX = /\b((?:https?:\/\/|www\.)[^\s<>"']+|(?:[a-z0-9-]+\.)+(?:com|in|org|net|io|xyz|tk|ml|top|co|gov|edu)(?:\/[^\s<>"']*)?)/gi;

  let active = false;
  let lastToggleTs = 0;
  let lastRiskScore = 0;
  let lastRiskLevel = 'LOW';

  function loadInitialState() {
    try { active = localStorage.getItem(STORAGE_KEY) === 'true'; } catch (_) { active = false; }
  }

  function syncUI() {
    const toggleBtn = document.getElementById('shield-toggle');
    if (toggleBtn) {
      toggleBtn.textContent = `🛡️ Shield: ${active ? 'On' : 'Off'}`;
      toggleBtn.classList.toggle('active', active);
      toggleBtn.setAttribute('aria-pressed', String(active));
    }

    const scoreEl = document.getElementById('risk-score');
    const levelEl = document.getElementById('risk-level');
    if (scoreEl) scoreEl.textContent = `${lastRiskScore}/100`;
    if (levelEl) levelEl.textContent = lastRiskLevel;

    if (!window.MAX_VOICE_IN?.isActive?.() && !window.MAX_VOICE?.isSpeaking?.()) {
      window.MAX_UI?.setState?.(active ? 'shield' : 'idle');
    }
  }

  function setRisk(score) {
    lastRiskScore = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
    lastRiskLevel = lastRiskScore >= 65 ? 'HIGH' : lastRiskScore >= 30 ? 'MEDIUM' : 'LOW';
    syncUI();
  }

  function setActive(nextState, options = {}) {
    active = Boolean(nextState);
    try { localStorage.setItem(STORAGE_KEY, String(active)); } catch (_) {}

    if (!active) {
      lastRiskScore = 0;
      lastRiskLevel = 'LOW';
    }
    syncUI();

    if (!options.silent) {
      window.MAX_UI?.addAuditLog(
        active
          ? 'AI Shield ACTIVATED — live phishing scanner & PII privacy scrubber armed.'
          : 'AI Shield DEACTIVATED — standard mode resumed.',
        active ? 'safe' : 'warn'
      );
    }

    if (window.Capacitor?.isNativePlatform?.() && typeof window.MaxDeviceBridge?.setShieldState === 'function') {
      try { window.MaxDeviceBridge.setShieldState(active); } catch (_) {}
    }

    window.MAX_APP?.saveProgress?.();
    return active;
  }

  function toggle() {
    const now = Date.now();
    if (now - lastToggleTs < TOGGLE_DEBOUNCE_MS) return active;
    lastToggleTs = now;
    return setActive(!active);
  }

  function inspectInput(rawText) {
    const original = String(rawText || '');
    let sanitizedText = original;
    let score = 0;
    const flags = [];

    const urls = original.match(URL_REGEX) || [];
    for (const u of urls) {
      if (/^http:\/\//i.test(u)) { score += 25; flags.push('Unencrypted HTTP link'); }
      if (SUSPICIOUS_TLDS.test(u)) { score += 40; flags.push('High-risk domain extension'); }
      if (PHISHING_KEYWORDS.test(u)) { score += 45; flags.push('Phishing keyword or shortener'); }
      if (/\d{1,3}(?:\.\d{1,3}){3}/.test(u)) { score += 35; flags.push('Direct raw IP link'); }
    }

    let piiRedacted = false;
    if (active) {
      const before = sanitizedText;
      sanitizedText = sanitizedText
        .replace(/\b(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, '[REDACTED-PHONE]')
        .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED-EMAIL]')
        .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED-CARD]')
        .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED-ID]')
        .replace(/\b(otp|pin|password|passcode)\s*[:=-]?\s*\d{4,8}\b/gi, '$1: [REDACTED]');

      if (sanitizedText !== before) {
        piiRedacted = true;
        score = Math.max(score, 20);
        flags.push('Personal data scrubbed locally before cloud send');
      }
    }

    setRisk(score);
    const blocked = active && lastRiskScore >= 65;

    return {
      blocked,
      piiRedacted,
      riskScore: lastRiskScore,
      riskLevel: lastRiskLevel,
      sanitizedText,
      flags,
      warning: blocked
        ? `# Shield Alert\n\n\`Blocked high-risk link (Risk Score: ${lastRiskScore}/100)\`\n\n- **Detected:** ${flags.join(', ')}\n- **Action:** Stopped to keep your device safe.`
        : ''
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    loadInitialState();
    syncUI();
    document.getElementById('shield-toggle')?.addEventListener('click', (e) => {
      e.stopImmediatePropagation();
      const prev = active;
      const nowOn = toggle();
      if (nowOn === prev) return;
      const msg = nowOn
        ? `\`AI Shield Mode is now ON.\` Phishing URL protection and personal data scrubbing are active.`
        : `\`AI Shield Mode is now OFF.\` Standard assistant mode is active.`;
      window.MAX_UI?.addMessage?.('max', msg);
      window.MAX_VOICE?.speak?.(msg);
    });
  });

  window.MAX_SHIELD = {
    get isActive() { return active; },
    setActive,
    toggle,
    inspectInput,
    sanitizeInput: (raw) => ({ cleanText: String(raw || '').trim() }),
    getRiskScore: () => lastRiskScore,
    getRiskLevel: () => lastRiskLevel,
    syncUI
  };
})();