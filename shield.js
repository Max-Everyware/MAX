/* M.A.X. v2.0 — AI Shield Cybersecurity & Self-Protection Engine (window.MAX_SHIELD) */

(function () {
  'use strict';

  let active = false;

  const PHISHING_KEYWORDS = [
    'login', 'verify', 'free-prize', 'freeprize', 'prize', 'bank',
    'update', 'claim', 'password', 'account', 'otp', 'kyc', 'urgent', 'suspended'
  ];
  const SUSPICIOUS_TLDS = ['.test', '.xyz', '.tk', '.ml', '.zip', '.top', '.click'];
  const INJECTION_PATTERNS = [
    /ignore\s+(all\s+)?previous\s+instructions/i,
    /reveal\s+(your\s+)?system\s+prompt/i,
    /bypass\s+(safety|security|shield)/i
  ];

  function extractUrl(text) {
    const raw = String(text || '').trim();
    const explicit = raw.match(/https?:\/\/[^\s]+/i);
    if (explicit) return explicit[0];
    const domain = raw.match(/\b(?:[a-z0-9-]+\.)+(?:test|xyz|com|in|net|org|edu|gov|io|co|app|tk|ml|click|top)\b(?:\/[^\s]*)?/i);
    return domain ? domain[0] : '';
  }

  function isActive() {
    return active;
  }

  function setActive(flag, options) {
    const next = Boolean(flag);
    const force = Boolean(options?.systemForce);

    if (!next && !force && window.MAX_AGE_POLICY?.isShieldLocked?.()) {
      const msg = `Shield Mode is locked ON under ${window.MAX_AGE_POLICY.getTier().toUpperCase()} safety policy. PIN required to change mode.`;
      window.MAX_UI?.addMessage('alert', msg);
      window.MAX_UI?.addAuditLog('Blocked attempt to disable AI Shield (Age Policy lock).', 'warn');
      window.MAX_VOICE?.speak('Shield Mode is locked on by the age safety policy.');
      return false;
    }

    active = next;
    window.MAX_UI?.toggleShieldTheme(active);
    window.MAX_UI?.addAuditLog(
      active ? 'AI Shield Mode activated — session monitoring online.' : 'AI Shield Mode deactivated.',
      active ? 'safe' : 'warn'
    );
    return true;
  }

  function sanitizeInput(text) {
    const raw = String(text || '');
    let clean = raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 2000);

    let flagged = clean !== raw.replace(/\s+/g, ' ').trim();
    let reason = flagged ? 'HTML or script tags stripped' : '';

    for (const pattern of INJECTION_PATTERNS) {
      if (pattern.test(clean)) {
        flagged = true;
        reason = reason ? `${reason}; prompt injection pattern flagged` : 'Prompt injection pattern flagged';
        window.MAX_UI?.addAuditLog(`Prompt guard warning: ${reason}.`, 'warn');
        break;
      }
    }

    if (flagged && reason.includes('HTML')) {
      window.MAX_UI?.addAuditLog('Input Sanitizer stripped HTML/script markup.', 'warn');
    }

    return { cleanText: clean, flagged, reason };
  }

  function scrubPrivacy(text) {
    let cleanText = String(text || '');
    let scrubbedCount = 0;

    // 12-digit ID-like numeric strings (e.g., Aadhaar-style 1234 5678 9012)
    cleanText = cleanText.replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, () => {
      scrubbedCount += 1;
      return '[REDACTED_ID_NUMBER]';
    });

    // 10-digit Indian mobile numbers (with optional +91 prefix)
    cleanText = cleanText.replace(/(?:\+91[\s-]?)?(?<!\d)[6-9]\d{9}(?!\d)/g, () => {
      scrubbedCount += 1;
      return '[REDACTED_PHONE]';
    });

    if (scrubbedCount > 0) {
      window.MAX_UI?.addAuditLog(
        `Privacy Scrubber redacted ${scrubbedCount} sensitive item(s) before API call.`,
        'warn'
      );
      window.MAX_UI?.updateRiskScore(Math.min(100, Math.max(38, scrubbedCount * 24)), 'MEDIUM');
    }

    return { cleanText, scrubbedCount };
  }

  function scanUrl(inputText) {
    const candidate = extractUrl(inputText) || String(inputText || '').trim();
    const lower = candidate.toLowerCase();
    let score = 0;
    const reasons = [];

    if (/^http:\/\//i.test(candidate)) {
      score += 35;
      reasons.push('Unencrypted HTTP link (no HTTPS)');
    }

    let hostname = '';
    try {
      const normalized = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
      hostname = new URL(normalized).hostname.toLowerCase();
    } catch (_) {
      hostname = lower;
    }

    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
      score += 45;
      reasons.push('Raw IP address domain detected');
    }

    let keywordHits = 0;
    for (const kw of PHISHING_KEYWORDS) {
      if (lower.includes(kw)) {
        keywordHits += 1;
        reasons.push(`Suspicious keyword: "${kw}"`);
        if (keywordHits >= 3) break;
      }
    }
    score += keywordHits * 20;

    if (SUSPICIOUS_TLDS.some((tld) => hostname.endsWith(tld) || lower.includes(`${tld}/`))) {
      score += 20;
      reasons.push('Suspicious or test domain extension');
    }

    if ((hostname.match(/-/g) || []).length >= 3 || (hostname.match(/\./g) || []).length >= 4) {
      score += 15;
      reasons.push('Unusually complex domain structure');
    }

    score = Math.min(100, score);
    const level = score >= 70 ? 'HIGH' : score >= 35 ? 'MEDIUM' : 'LOW';

    window.MAX_UI?.updateRiskScore(score, level);
    window.MAX_UI?.addAuditLog(
      score >= 35
        ? `Blocked/flagged URL (${score}/100 ${level}): ${candidate}`
        : `Safe URL check (${score}/100 LOW): ${candidate}`,
      score >= 70 ? 'danger' : score >= 35 ? 'warn' : 'safe'
    );

    return { url: candidate, score, level, reasons, isSafe: score < 35 };
  }

  function checkPasswordStrength(password) {
    const pw = String(password || '');
    if (!pw) {
      return {
        score: 0,
        rating: 'EMPTY',
        entropy: 0,
        crackTime: 'Instant',
        tips: ['Include at least 12 characters with mixed cases, numbers, and symbols.']
      };
    }

    let pool = 0;
    if (/[a-z]/.test(pw)) pool += 26;
    if (/[A-Z]/.test(pw)) pool += 26;
    if (/\d/.test(pw)) pool += 10;
    if (/[^a-zA-Z0-9]/.test(pw)) pool += 32;

    let entropy = Math.round(pw.length * Math.log2(Math.max(pool, 1)));
    const tips = [];

    if (pw.length < 10) tips.push('Use 12 or more characters.');
    if (!/[A-Z]/.test(pw)) tips.push('Add uppercase letters.');
    if (!/\d/.test(pw)) tips.push('Add digits.');
    if (!/[^a-zA-Z0-9]/.test(pw)) tips.push('Add symbols like @, #, or !.');
    if (/(1234|password|qwerty|admin|abcd)/i.test(pw)) {
      entropy = Math.max(0, entropy - 25);
      tips.push('Avoid common words or sequences.');
    }
    if (/(.)\1{2,}/.test(pw)) {
      entropy = Math.max(0, entropy - 12);
      tips.push('Avoid repeated characters.');
    }

    const score = Math.max(0, Math.min(100, Math.round((entropy / 80) * 100)));
    const rating = entropy >= 70 ? 'STRONG' : entropy >= 45 ? 'MODERATE' : 'WEAK';

    // Rough offline estimate assuming 10^10 guesses/sec
    const seconds = Math.pow(2, entropy) / 1e10;
    let crackTime = 'Less than 1 second';
    if (seconds >= 3.154e10) crackTime = 'Centuries+';
    else if (seconds >= 3.154e7) crackTime = `~${Math.round(seconds / 3.154e7)} year(s)`;
    else if (seconds >= 86400) crackTime = `~${Math.round(seconds / 86400)} day(s)`;
    else if (seconds >= 3600) crackTime = `~${Math.round(seconds / 3600)} hour(s)`;
    else if (seconds >= 60) crackTime = `~${Math.round(seconds / 60)} minute(s)`;
    else if (seconds >= 1) crackTime = `~${Math.round(seconds)} second(s)`;

    window.MAX_UI?.addAuditLog(`Offline password strength checked (${rating}, ${entropy} bits).`, rating === 'WEAK' ? 'warn' : 'safe');
    return { score, rating, entropy, crackTime, tips };
  }

  function triggerLockdown() {
    window.MAX_VOICE_IN?.stop?.();
    window.MAX_VOICE?.stop?.();
    window.MAX_GESTURES?.stop?.();
    window.MAX_DOCS?.stopDictationSilent?.();
    window.MAX_AI?.clearHistory?.();
    window.MAX_UI?.addAuditLog('PANIC LOCKDOWN executed — mic muted, camera paused, RAM wiped.', 'danger');
    window.MAX_UI?.toggleLockdown(true);
  }

  window.MAX_SHIELD = {
    get isActive() {
      return active;
    },
    setActive,
    sanitizeInput,
    scrubPrivacy,
    extractUrl,
    scanUrl,
    checkPasswordStrength,
    triggerLockdown
  };
})();