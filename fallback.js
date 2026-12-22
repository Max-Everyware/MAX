/* M.A.X. v2.0 — General Offline & API Fallback Responder (window.MAX_FALLBACK) */

(function () {
  'use strict';

  function getTimeReply() {
    const now = new Date();
    const time = now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
    const date = now.toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
    return `Current time is ${time}, and today is ${date}.`;
  }

  window.MAX_FALLBACK = {
    getReply(userText, reason) {
      const q = String(userText || '').trim().toLowerCase();

      if (/\b(time|date|day|today)\b/.test(q)) {
        return getTimeReply();
      }
      if (/^(hi|hello|hey|namaste|hi max|hey max|good morning|good afternoon|good evening)\b/.test(q)) {
        return 'Hey! I am MAX, your personal AI assistant. How can I help you today?';
      }
      if (q.includes('introduce yourself') || q.includes('who are you') || q.includes('what are you')) {
        return 'I am MAX, Mobile Autonomous eXperience — your voice-first AI assistant for everyday questions, device controls, security checks, and offline notes.';
      }
      if (q.includes('thank')) {
        return 'Anytime! Let me know if you need anything else.';
      }

      if (reason === 'offline') {
        return '# Offline Assistance\n\n`Live global knowledge is unavailable while offline.` ' +
          'I can still answer basic questions, check time or device status, run security checks, or create offline documents.\n\n' +
          '### Follow-Up\nWhich offline task would you like me to help with?';
      }
      if (reason === 'no_key') {
        return '# Live AI Setup\n\n`The cloud assistant is not currently configured on this device.` ' +
          'The built-in cloud proxy remains available when present; otherwise, add a valid API key with "set key YOUR_API_KEY".\n\n' +
          '### Follow-Up\nWould you like help checking your AI connection?';
      }
      if (reason === 'rate_limit') {
        return 'The Gemini API rate limit was reached. Wait a few seconds and try again.';
      }
      if (reason === 'model_not_found') {
        return 'That Gemini model name was not found. Type "set model gemini-2.5-flash" to switch to an active model.';
      }
      if (reason === 'blocked') {
        return 'That request was blocked by the active safety policy. Please try a different question.';
      }

      return 'I could not reach the Gemini cloud API right now. Check the AI Shield Audit Log below for the exact error code.';
    }
  };
})();
