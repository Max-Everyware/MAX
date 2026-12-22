/* M.A.X. v6.0 — AI Shield Security Engine (Null-Safe Web + APK Control, PII Scrubber, URL Risk Scorer) */

(function () {
  'use strict';

  const STORAGE_KEY = 'MAX_SHIELD_ACTIVE';

  const SUSPICIOUS_TLDS = /\.(tk|ml|ga|cf|gq|xyz|top|buzz|click|work|zip|mov|loan|ru)\b/i;
  const PHISHING_KEYWORDS = /(free-?money|claim-?prize|urgent-?kyc|verify-?bank|update-?pan|lottery|otp-?verify|login-?secure|account-?suspend|bit\.ly|tinyurl\.com)/i;
  const URL_REGEX = /\b((?:https?:\/\/|www\.)[^\s<>"']+|(?:[a-z0-9-]+\.)+(?:com|in|org|net|io|xyz|tk|ml|top|co|gov|edu)(?:\/[^\s<>"']*)?)/gi;

  let active = false;
  let lastRiskScore = 0;
  let lastRiskLevel = 'LOW';

  function loadInitialState() {
    try {
      active = localStorage.getItem(STORAGE_KEY) === 'true';
    } catch (_) {
      active = false;
    }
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
    const target = Boolean(nextState);
    active = target;

    try {
      localStorage.setItem(STORAGE_KEY, String(active));
    } catch (_) {}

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

    // Notify native APK bridge if teammate exposes an Android security hook
    if (window.Capacitor?.isNativePlatform?.() && typeof window.MaxDeviceBridge?.setShieldState === 'function') {
      try { window.MaxDeviceBridge.setShieldState(active); } catch (_) {}
    }

    window.MAX_APP?.saveProgress?.();
    return active;
  }

  function toggle() {
    return setActive(!active);
  }

  /* Scan URLs & Scrub Sensitive PII (Phone, Email, Aadhaar, Card, OTP) */
  function inspectInput(rawText) {
    const original = String(rawText || '');
    let sanitizedText = original;
    let score = 0;
    const flags = [];

    // 1. URL Phishing Analysis
    const urls = original.match(URL_REGEX) || [];
    for (const u of urls) {
      if (/^http:\/\//i.test(u)) {
        score += 25;
        flags.push('Unencrypted HTTP link');
      }
      if (SUSPICIOUS_TLDS.test(u)) {
        score += 40;
        flags.push('High-risk domain extension');
      }
      if (PHISHING_KEYWORDS.test(u)) {
        score += 45;
        flags.push('Phishing keyword or shortener');
      }
      if (/\d{1,3}(?:\.\d{1,3}){3}/.test(u)) {
        score += 35;
        flags.push('Direct raw IP link');
      }
    }

    // 2. PII Redaction when Shield is ON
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
    if (flags.length) {
      window.MAX_UI?.addAuditLog(
        `Shield scan (${lastRiskScore}/100 ${lastRiskLevel}): ${flags.join(', ')}`,
        blocked ? 'danger' : 'warn'
      );
    }

    return {
      blocked,
      piiRedacted,
      riskScore: lastRiskScore,
      riskLevel: lastRiskLevel,
      sanitizedText,
      flags,
      warning: blocked
        ? `# Shield Alert\n\n` +
          `\`Blocked high-risk link (Risk Score: ${lastRiskScore}/100)\`\n\n` +
          `- **Detected:** ${flags.join(', ')}\n` +
          `- **Action:** Request stopped to protect your device and accounts.\n\n` +
          `Do you want me to keep \`AI Shield\` armed or explain why this link is risky?`
        : ''
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    loadInitialState();
    syncUI();
    document.getElementById('shield-toggle')?.addEventListener('click', () => {
      const nowOn = toggle();
      const msg = nowOn
        ? `\`AI Shield Mode is now ON.\` Phishing URL protection and personal data scrubbing are active.`
        : `\`AI Shield Mode is now OFF.\` Standard assistant mode is active.`;
      window.MAX_UI?.addMessage?.('max', msg);
      window.MAX_VOICE?.speak?.(msg);
    });
  });

  window.MAX_SHIELD = {
    get isActive() {
      return active;
    },
    setActive,
    toggle,
    inspectInput,
    getRiskScore: () => lastRiskScore,
    getRiskLevel: () => lastRiskLevel,
    syncUI
  };
})();