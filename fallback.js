/* M.A.X. v2.0 — Offline & API Fallback Responder (window.MAX_FALLBACK) */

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

      // Answer basic local queries even without internet or API key
      if (/\b(time|date|day|today)\b/.test(q)) {
        return getTimeReply();
      }
      if (/^(hi|hello|hey|namaste|hi max|hey max|good morning|good afternoon|good evening)\b/.test(q)) {
        return 'Hey bro! Nenu MAX, offline-first mode lo ready ga unnanu. Device controls, URL scan, quiz, or documents kosam adagandi.';
      }
      if (q.includes('introduce yourself') || q.includes('who are you') || q.includes('what are you')) {
        return 'Hello! I am MAX, Mobile Autonomous eXperience. I combine offline device controls, AI Shield cybersecurity checks, assistive documents, and Gemini AI in one secure app.';
      }
      if (q.includes('thank')) {
        return 'Anytime bro! Inkoka command cheppandi.';
      }

      if (reason === 'offline') {
        return 'Internet offline lo undhi bro. Ayina parledhu — flashlight, battery, quiz, fest schedule, URL scan, password check, and offline documents anni local ga panichesayi.';
      }
      if (reason === 'no_key') {
        return 'Gemini API key inka set avaledhu bro. Live AI replies kosam command bar lo "set key MEE_API_KEY" ani pampandi. Offline tools ippude vadukovachu.';
      }
      if (reason === 'rate_limit') {
        return 'Gemini free-tier rate limit temporarily hit ayindhi. Konni seconds aagi malli try cheyandi; offline Shield and utility commands ventane panichesayi.';
      }
      if (reason === 'model_not_found') {
        return 'Configured Gemini model ID match avaledhu bro. Google AI Studio lo active Flash model peru check chesi "set model MODEL_NAME" ani pampandi.';
      }
      if (reason === 'blocked') {
        return 'Aa request ni current Age Safety Policy block chesindhi. Vere study or utility topic adagandi.';
      }

      return 'Cloud AI temporary ga reach avvatledhu bro. Local backup active lo undhi — offline commands, URL security scan, quiz, or documents try cheyandi.';
    }
  };
})();