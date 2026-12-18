/* M.A.X. v2.0 — Core Offline-First Local Command Router & App Controller */

(function () {
  'use strict';

  const DEFAULT_QUIZ = [
    {
      q: 'What does HTTPS stand for?',
      options: ['A) HyperText Transfer Protocol Secure', 'B) High Tech Transfer System', 'C) Hyper Tool Text Server'],
      answer: 'a',
      keywords: ['secure', 'hypertext transfer protocol secure']
    },
    {
      q: 'Which data structure follows LIFO (Last In, First Out)?',
      options: ['A) Queue', 'B) Stack', 'C) Linked List'],
      answer: 'b',
      keywords: ['stack']
    },
    {
      q: 'What does API stand for?',
      options: ['A) App Program Index', 'B) Application Programming Interface', 'C) Automated Protocol Input'],
      answer: 'b',
      keywords: ['application programming interface']
    }
  ];

  const DEFAULT_FLASHCARDS = [
    'Stack: Follows LIFO. Operations are push, pop, and peek.',
    'Queue: Follows FIFO. Elements enter at rear and leave at front.',
    'OOP Pillars: Encapsulation, Abstraction, Inheritance, and Polymorphism.',
    'Phishing Defense: Always verify HTTPS, check exact domain spelling, and never enter OTP on unverified links.'
  ];

  const DEFAULT_FAQS = [
    { match: ['fest schedule', 'fest events', 'polytechnic fest schedule'], reply: 'Fest showcase timings are managed locally in commands.js. Update commands.js for exact Polytechnic Fest schedules.' },
    { match: ['fest stall', 'stall location', 'stall number', 'campus stalls'], reply: 'Fest stall locations and campus directions are loaded from commands.js with zero internet required.' }
  ];

  let quizState = null;
  let flashcardIdx = 0;
  let activeTimerId = null;

  function say(text, sender) {
    if (!text) return;
    window.MAX_UI?.addMessage(sender || 'max', text);
    if (sender !== 'alert' || true) {
      window.MAX_VOICE?.speak(text);
    }
  }

  function safeCalculate(raw) {
    const normalized = String(raw || '')
      .toLowerCase()
      .replace(/^(calculate|what is|solve|math)\s+/i, '')
      .replace(/\bmultiplied by\b|\btimes\b|\binto\b/g, '*')
      .replace(/\bdivided by\b/g, '/')
      .replace(/\bplus\b/g, '+')
      .replace(/\bminus\b/g, '-')
      .replace(/(\d)\s*x\s*(\d)/g, '$1 * $2')
      .replace(/[^0-9+\-*/().%\s]/g, '')
      .trim();

    if (!normalized || !/\d/.test(normalized) || !/[+\-*/%]/.test(normalized)) return null;
    if (!/^[0-9+\-*/().%\s]+$/.test(normalized)) return null;

    try {
      const result = Function(`"use strict"; return (${normalized});`)();
      if (typeof result === 'number' && Number.isFinite(result)) {
        const rounded = Math.round(result * 10000) / 10000;
        return `${normalized} equals ${rounded}.`;
      }
    } catch (_) {}
    return null;
  }

  function convertUnits(lower) {
    const m = lower.match(/convert\s+(-?\d+(?:\.\d+)?)\s*(km|m|cm|kg|g|c|celsius|f|fahrenheit|hr|hours?|min|minutes?|mb|kb)\s+(?:to|into)\s+(km|m|cm|kg|g|c|celsius|f|fahrenheit|hr|hours?|min|minutes?|mb|kb)/i);
    if (!m) return null;
    const val = parseFloat(m[1]);
    const from = m[2].toLowerCase().replace(/^celsius$/, 'c').replace(/^fahrenheit$/, 'f').replace(/^hours?$/, 'hr').replace(/^minutes?$/, 'min');
    const to = m[3].toLowerCase().replace(/^celsius$/, 'c').replace(/^fahrenheit$/, 'f').replace(/^hours?$/, 'hr').replace(/^minutes?$/, 'min');

    const map = {
      'km->m': val * 1000,
      'm->km': val / 1000,
      'm->cm': val * 100,
      'cm->m': val / 100,
      'kg->g': val * 1000,
      'g->kg': val / 1000,
      'c->f': (val * 9) / 5 + 32,
      'f->c': ((val - 32) * 5) / 9,
      'hr->min': val * 60,
      'min->hr': val / 60,
      'mb->kb': val * 1024,
      'kb->mb': val / 1024
    };
    const key = `${from}->${to}`;
    if (!(key in map)) return null;
    const out = Math.round(map[key] * 1000) / 1000;
    return `${val} ${from} equals ${out} ${to}.`;
  }

  function startLocalTimer(seconds, label) {
    if (activeTimerId) clearTimeout(activeTimerId);
    const secs = Math.max(1, Math.min(7200, Math.round(seconds)));
    if (window.MaxDeviceBridge?.setTimer) {
      try {
        window.MaxDeviceBridge.setTimer(secs, label);
      } catch (_) {}
    }
    activeTimerId = setTimeout(() => {
      activeTimerId = null;
      const doneMsg = `${label} complete ayindhi bro!`;
      window.MAX_UI?.addMessage('alert', doneMsg);
      window.MAX_VOICE?.speak(doneMsg);
    }, secs * 1000);

    const display = secs >= 60 ? `${Math.round(secs / 60)} minute(s)` : `${secs} second(s)`;
    return `${label} started for ${display}.`;
  }

  function checkOfflineDeviceAction(lower) {
    const checkAllow = (action) => {
      const verdict = window.MAX_AGE_POLICY?.isDeviceActionAllowed?.(action);
      if (verdict && !verdict.allowed) {
        return { blocked: true, msg: verdict.reason };
      }
      return { blocked: false };
    };

    const bridge = window.MaxDeviceBridge;

    if (lower.includes('flashlight') || lower.includes('torch')) {
      const on = !/\boff\b/.test(lower);
      if (bridge?.setTorch) {
        bridge.setTorch(on);
        return `Flashlight turned ${on ? 'ON' : 'OFF'} offline.`;
      }
      return `Offline router matched: Flashlight ${on ? 'ON' : 'OFF'}. (Connect Android APK bridge for real hardware torch.)`;
    }

    if (lower.includes('volume up') || lower.includes('increase volume')) {
      if (bridge?.adjustVolume) {
        bridge.adjustVolume('up');
        return 'Volume increased.';
      }
      return 'Offline router matched: Volume UP (requires Android APK bridge).';
    }
    if (lower.includes('volume down') || lower.includes('decrease volume')) {
      if (bridge?.adjustVolume) {
        bridge.adjustVolume('down');
        return 'Volume decreased.';
      }
      return 'Offline router matched: Volume DOWN (requires Android APK bridge).';
    }
    if (lower.includes('mute volume') || lower === 'mute') {
      if (bridge?.adjustVolume) {
        bridge.adjustVolume('mute');
        return 'Device muted.';
      }
      return 'Offline router matched: Mute (requires Android APK bridge).';
    }

    if (lower.includes('brightness')) {
      const numMatch = lower.match(/\d{1,3}/);
      const val = numMatch ? Math.min(100, Number(numMatch[0])) : lower.includes('low') ? 20 : 90;
      if (bridge?.setBrightness) {
        bridge.setBrightness(val);
        return `Brightness set to ${val} percent.`;
      }
      return `Offline router matched: Brightness ${val}% (requires Android APK bridge).`;
    }

    if (lower.includes('open camera')) {
      if (bridge?.openCamera) {
        bridge.openCamera();
        return 'Opening camera offline.';
      }
      return 'Offline router matched: Open Camera (available inside Android APK).';
    }

    if (lower.includes('battery')) {
      if (bridge?.getBattery) {
        const pct = bridge.getBattery();
        return `Battery level is ${pct} percent.`;
      }
      if (typeof navigator.getBattery === 'function') {
        navigator.getBattery().then((b) => {
          say(`Battery level is ${Math.round(b.level * 100)} percent${b.charging ? ' and charging.' : '.'}`);
        }).catch(() => say('Battery info unavailable here.'));
        return '__ASYNC__';
      }
      return 'Battery info unavailable in this browser.';
    }

    if (lower.includes('wifi') || lower.includes('wi-fi') || lower.includes('bluetooth')) {
      if (bridge?.openConnectivityPanel) {
        bridge.openConnectivityPanel();
        return 'Opening connectivity panel.';
      }
      return 'Offline router matched: Connectivity panel (available inside Android APK).';
    }

    if (lower.includes('go home') || lower.includes('home screen')) {
      if (bridge?.performGlobalAction) {
        bridge.performGlobalAction('home');
        return 'Returning home.';
      }
      return 'Offline router matched: Home action (requires Android Accessibility bridge).';
    }
    if (lower.includes('go back')) {
      if (bridge?.performGlobalAction) {
        bridge.performGlobalAction('back');
        return 'Going back.';
      }
      return 'Offline router matched: Back action (requires Android Accessibility bridge).';
    }

    if (lower.startsWith('set alarm')) {
      if (bridge?.setAlarm) {
        bridge.setAlarm(lower.replace('set alarm', '').trim(), 'M.A.X. Alarm');
        return 'Alarm request sent offline.';
      }
      return 'Offline router matched: Set Alarm (available inside Android APK).';
    }

    if (lower.includes('pomodoro') || lower.includes('25 minute timer')) {
      return startLocalTimer(25 * 60, 'Pomodoro focus timer');
    }
    const timerMatch = lower.match(/(?:set|start)\s+(?:a\s+)?timer\s+(?:for\s+)?(\d+)\s*(second|sec|s|minute|min|m)/);
    if (timerMatch) {
      const amount = Number(timerMatch[1]);
      const isMin = timerMatch[2].startsWith('m');
      return startLocalTimer(isMin ? amount * 60 : amount, 'Timer');
    }

    const callMatch = lower.match(/^call\s+(.+)/);
    if (callMatch) {
      const gate = checkAllow('call');
      if (gate.blocked) return `__ALERT__${gate.msg}`;
      if (bridge?.dialOrSms) {
        bridge.dialOrSms('call', callMatch[1].trim(), '');
        return `Dialing ${callMatch[1].trim()}.`;
      }
      return `Offline router matched: Call ${callMatch[1].trim()} (works in Android APK).`;
    }

    const smsMatch = lower.match(/^sms\s+(\S+)\s*(.*)/);
    if (smsMatch) {
      const gate = checkAllow('sms');
      if (gate.blocked) return `__ALERT__${gate.msg}`;
      if (bridge?.dialOrSms) {
        bridge.dialOrSms('sms', smsMatch[1], smsMatch[2] || '');
        return `Preparing SMS to ${smsMatch[1]}.`;
      }
      return `Offline router matched: SMS to ${smsMatch[1]} (works in Android APK).`;
    }

    const openMatch = lower.match(/^open\s+([a-z0-9\s]{2,25})$/);
    if (openMatch && !openMatch[1].includes('document')) {
      const appName = openMatch[1].trim();
      const gate = checkAllow('open_app');
      if (gate.blocked) return `__ALERT__${gate.msg}`;
      if (bridge?.openApp) {
        bridge.openApp(appName);
        return `Opening ${appName} offline.`;
      }
      return `Offline router matched: Open ${appName} (available inside Android APK).`;
    }

    return null;
  }

  function switchMood(mood) {
    const btn = document.querySelector(`#mood-selector button[data-mood="${mood}"]`);
    if (btn) btn.click();
    const chip = document.getElementById('active-mode-chip');
    if (chip) chip.textContent = mood.toUpperCase();
    say(`${mood.toUpperCase()} mode activated.`);
  }

  function getQuizBank() {
    const bank = window.MAX_COMMANDS?.quizBank;
    return Array.isArray(bank) && bank.length >= 1 ? bank : DEFAULT_QUIZ;
  }

  function getFlashcards() {
    const cards = window.MAX_COMMANDS?.flashcards;
    return Array.isArray(cards) && cards.length >= 1 ? cards : DEFAULT_FLASHCARDS;
  }

  function askCurrentQuizQuestion() {
    const item = quizState.items[quizState.index];
    say(`Question ${quizState.index + 1} of ${quizState.items.length}: ${item.q} ${item.options.join(', ')}`);
  }

  async function handleInput(rawText, source) {
    const raw = String(rawText || '').trim();
    if (!raw) return;

    // 1. Sanitize input (strip HTML/scripts & flag injection patterns)
    const sanitized = window.MAX_SHIELD?.sanitizeInput(raw) || { cleanText: raw };
    const cleanText = sanitized.cleanText;
    if (!cleanText) return;
    const lower = cleanText.toLowerCase();

    // 2. Silent secret config commands (NEVER print API key or PIN into chat feed!)
    const keyMatch = cleanText.match(/^set\s+key\s+(\S+)$/i);
    if (keyMatch) {
      window.MAX_AI?.setApiKey(keyMatch[1]);
      window.MAX_UI?.addMessage('max', 'Gemini API key saved safely on this device (not pushed to GitHub). Ready for live AI.');
      window.MAX_VOICE?.speak('API key saved safely.');
      return;
    }
    if (lower === 'clear key') {
      window.MAX_AI?.clearApiKey();
      say('Gemini API key cleared from local storage.');
      return;
    }
    const modelMatch = cleanText.match(/^set\s+model\s+(\S+)$/i);
    if (modelMatch) {
      window.MAX_AI?.setModel(modelMatch[1]);
      say(`Gemini model updated to ${modelMatch[1]}.`);
      return;
    }
    if (lower === 'show model') {
      say(`Active Gemini model is ${window.MAX_AI?.getModel?.() || 'not set'}.`);
      return;
    }

    // Password check command (never echo password to chat!)
    const pwMatch = cleanText.match(/^check\s+password\s+(.+)$/i);
    if (pwMatch) {
      window.MAX_UI?.addMessage('user', 'check password [HIDDEN]');
      const res = window.MAX_SHIELD.checkPasswordStrength(pwMatch[1]);
      const tipStr = res.tips.length ? ` Tips: ${res.tips.join(' ')}` : ' Great password hygiene.';
      say(`Offline password audit: ${res.rating}, entropy ${res.entropy} bits, estimated crack time ${res.crackTime}.${tipStr}`);
      return;
    }

    // Inline PIN commands (hide PIN digits in chat feed!)
    const setPinMatch = cleanText.match(/^set\s+pin\s+(\d{4})(?:\s+(\d{4}))?$/i);
    if (setPinMatch) {
      window.MAX_UI?.addMessage('user', 'set pin ••••');
      const res = await window.MAX_AGE_POLICY?.setPin(setPinMatch[1], setPinMatch[2]);
      say(res?.message || 'Age policy module not loaded.', res?.ok ? 'max' : 'alert');
      return;
    }

    const modePinMatch = cleanText.match(/^(child|teen|adult|standard)\s+mode(?:\s+(\d{4}))?$/i);
    if (modePinMatch) {
      const targetTier = modePinMatch[1].toLowerCase() === 'standard' ? 'adult' : modePinMatch[1].toLowerCase();
      window.MAX_UI?.addMessage('user', modePinMatch[2] ? `${targetTier} mode ••••` : `${targetTier} mode`);
      if (!window.MAX_AGE_POLICY) {
        say('Add age-policy.js to index.html to enable Age Policy tiers.', 'alert');
        return;
      }
      const res = await window.MAX_AGE_POLICY.setTier(targetTier, modePinMatch[2]);
      if (res.needsPin) {
        window.MAX_AGE_POLICY.verifyPinPrompt(`Enter PIN to switch to ${targetTier.toUpperCase()} mode.`, async (pin) => {
          const r = await window.MAX_AGE_POLICY.setTier(targetTier, pin);
          say(r.message, r.ok ? 'max' : 'alert');
        });
        return;
      }
      say(res.message, res.ok ? 'max' : 'alert');
      return;
    }

    // Safe to echo user message (scrub sensitive numbers right before display if needed)
    const preScrub = window.MAX_SHIELD?.scrubPrivacy(cleanText) || { cleanText, scrubbedCount: 0 };
    window.MAX_UI?.addMessage('user', preScrub.scrubbedCount > 0 ? preScrub.cleanText : cleanText);

    // 3. Panic Lockdown
    if (lower.includes('lockdown') || lower.includes('panic mode') || lower === 'panic') {
      window.MAX_SHIELD?.triggerLockdown();
      return;
    }

    // 4. Age Policy status
    if (lower.includes('age policy') || lower === 'current mode') {
      const tier = window.MAX_AGE_POLICY?.getTier?.() || 'adult';
      const locked = window.MAX_AGE_POLICY?.isShieldLocked?.() ? 'locked ON' : 'toggleable';
      say(`Active safety tier is ${tier.toUpperCase()}. AI Shield is ${locked}.`);
      return;
    }

    // 5. Shield Mode & Persona Mood commands
    if (lower.includes('activate shield') || lower.includes('shield on') || lower === 'enable shield') {
      window.MAX_SHIELD?.setActive(true);
      say('AI Shield Mode active. Session theme shifted to Emerald.');
      return;
    }
    if (lower.includes('deactivate shield') || lower.includes('shield off') || lower === 'disable shield') {
      const ok = window.MAX_SHIELD?.setActive(false);
      if (ok) say('AI Shield Mode deactivated.');
      return;
    }
    if (lower === 'study mode' || lower === 'switch to study mode') {
      switchMood('study');
      return;
    }
    if (lower === 'bro mode' || lower === 'switch to bro mode') {
      switchMood('bro');
      return;
    }
    if (lower === 'stage mode' || lower === 'switch to stage mode') {
      switchMood('stage');
      return;
    }

    // 6. Active Dictation / Template Flow
    if (window.MAX_DOCS?.isDictating?.()) {
      const reply = window.MAX_DOCS.handleDictationInput(cleanText);
      if (reply) say(reply);
      return;
    }

    // 7. Assistive Offline Docs Triggers
    if (lower.includes('create a new document') || lower === 'new document' || lower === 'start dictation') {
      const msg = window.MAX_DOCS?.createDocument();
      say(msg || 'Add offline-docs.js to index.html to enable Assistive Docs.', msg ? 'max' : 'alert');
      return;
    }
    if (lower === 'open documents' || lower === 'open document' || lower === 'show document') {
      if (window.MAX_DOCS) {
        window.MAX_DOCS.open();
        say('Opened offline document workspace.');
      } else {
        say('Add offline-docs.js to index.html first.', 'alert');
      }
      return;
    }
    if (/(leave letter|medical note|shopping list|emergency contact card)/i.test(lower)) {
      const msg = window.MAX_DOCS?.startTemplate(lower);
      if (msg) {
        say(msg);
        return;
      }
    }

    // 8. Quiz Battle Active Answer Handling
    if (quizState) {
      if (lower.includes('stop quiz') || lower === 'exit quiz') {
        quizState = null;
        say('Quiz ended.');
        return;
      }
      const item = quizState.items[quizState.index];
      const pick = lower.match(/\b([abc])\b/)?.[1];
      const isRight =
        pick === item.answer ||
        (item.keywords || []).some((kw) => lower.includes(kw));

      if (isRight) {
        quizState.score += 1;
        window.MAX_UI?.addMessage('max', 'Correct answer bro!');
      } else {
        window.MAX_UI?.addMessage('max', `Nice try! Correct option is ${item.answer.toUpperCase()}.`);
      }

      quizState.index += 1;
      if (quizState.index < quizState.items.length) {
        askCurrentQuizQuestion();
      } else {
        const finalMsg = `Quiz Battle finished! Your score is ${quizState.score} out of ${quizState.items.length}.`;
        quizState = null;
        say(finalMsg);
      }
      return;
    }

    // 9. URL Security Scan + Age Policy Link Filter
    const urlFound = window.MAX_SHIELD?.extractUrl?.(cleanText);
    if (urlFound) {
      const scan = window.MAX_SHIELD.scanUrl(urlFound);
      const ageCheck = window.MAX_AGE_POLICY?.isUrlAllowed?.(urlFound, scan.score) || { allowed: scan.score < 70 };
      if (!scan.isSafe || !ageCheck.allowed) {
        const reasons = scan.reasons.length ? scan.reasons.join(', ') : ageCheck.reason;
        say(`Security alert! Risk score ${scan.score} out of 100 (${scan.level}). ${reasons}. Link blocked.`, 'alert');
      } else {
        say(`URL check passed! Risk score ${scan.score} out of 100 (${scan.level}). HTTPS looks clean.`);
      }
      return;
    }

    // 10. Offline Device Control Router (runs BEFORE cloud AI!)
    const deviceRes = checkOfflineDeviceAction(lower);
    if (deviceRes === '__ASYNC__') return;
    if (deviceRes) {
      if (deviceRes.startsWith('__ALERT__')) {
        say(deviceRes.replace('__ALERT__', ''), 'alert');
      } else {
        say(deviceRes);
      }
      return;
    }

    // 11. Local Utilities: Calculator, Unit Converter, Quiz, Flashcards, Fest FAQs
    const calcReply = safeCalculate(cleanText);
    if (calcReply) {
      say(calcReply);
      return;
    }

    const unitReply = convertUnits(lower);
    if (unitReply) {
      say(unitReply);
      return;
    }

    if (lower.includes('start quiz') || lower.includes('quiz battle') || lower === 'quiz') {
      const bank = getQuizBank().slice(0, 3);
      quizState = { items: bank, index: 0, score: 0 };
      askCurrentQuizQuestion();
      return;
    }

    if (lower.includes('flashcard')) {
      const cards = getFlashcards();
      const card = cards[flashcardIdx % cards.length];
      flashcardIdx += 1;
      say(`Flashcard: ${card}`);
      return;
    }

    const faqs = Array.isArray(window.MAX_COMMANDS?.faqs) ? window.MAX_COMMANDS.faqs : DEFAULT_FAQS;
    for (const faq of faqs) {
      const keys = faq.match || faq.keywords || [];
      if (keys.some((k) => lower.includes(String(k).toLowerCase()))) {
        if (faq.reply || faq.answer) {
          say(faq.reply || faq.answer);
          return;
        }
      }
    }

    // 12. Privacy Alert (if scrubber redacted phone/ID) -> Cloud Gemini AI
    if (preScrub.scrubbedCount > 0) {
      window.MAX_UI?.addMessage(
        'alert',
        `AI Shield redacted ${preScrub.scrubbedCount} sensitive phone/ID value(s) before calling Gemini API.`
      );
    }

    const aiReply = await window.MAX_AI?.ask(preScrub.cleanText);
    say(aiReply || window.MAX_FALLBACK?.getReply(preScrub.cleanText, 'network_error'));

    // Keep source unused lint clean
    void source;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const micBtn = document.getElementById('mic-btn');
    const shieldBtn = document.getElementById('shield-toggle');
    const sendBtn = document.getElementById('send-btn');
    const inputEl = document.getElementById('manual-input');

    micBtn?.addEventListener('click', () => {
      window.MAX_VOICE_IN?.toggle();
    });

    shieldBtn?.addEventListener('click', () => {
      window.MAX_SHIELD?.setActive(!window.MAX_SHIELD.isActive);
    });

    const submitText = () => {
      const val = inputEl?.value.trim();
      if (!val) return;
      inputEl.value = '';
      handleInput(val, 'text');
    };

    sendBtn?.addEventListener('click', submitText);
    inputEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        submitText();
      }
    });

    // Keep active-mode header chip synced when user clicks mood pills
    document.querySelectorAll('#mood-selector .mood-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mood = btn.dataset.mood || 'study';
        window.MAX_UI?.addAuditLog(`Persona switched to ${mood.toUpperCase()} mode.`, 'safe');
      });
    });

    window.MAX_VOICE_IN?.onCommand((transcript, source) => {
      handleInput(transcript, source);
    });

    window.MAX_UI?.addAuditLog('M.A.X. v2.0 Local Command Router connected.', 'safe');
  });
})();