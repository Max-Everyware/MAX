/* M.A.X. v2.1 — Core Offline-First Router, Global World-Language Switcher & Multilingual TTS */

(function () {
  'use strict';

  /* 60+ Global & Indian Languages (plus dynamic fallback for ANY other world language) */
  const WORLD_LANGUAGES = [
    { name: 'English', code: 'en-IN', aliases: ['english', 'eng', 'en'], greeting: 'Switched to English. How can I help you?' },
    { name: 'Tenglish', code: 'en-IN', aliases: ['tenglish', 'telugu english', 'hinglish telugu'], greeting: 'Tenglish mode on chesa bro! Cheppu em kavali?' },
    { name: 'Telugu', code: 'te-IN', aliases: ['telugu', 'తెలుగు'], greeting: 'తెలుగు భాషలోకి మార్చాను. మీకు ఎలా సహాయం చేయగలను?' },
    { name: 'Hindi', code: 'hi-IN', aliases: ['hindi', 'हिन्दी', 'हिंदी'], greeting: 'मैंने भाषा हिंदी में बदल दी है। मैं आपकी क्या मदद कर सकता हूँ?' },
    { name: 'Tamil', code: 'ta-IN', aliases: ['tamil', 'தமிழ்'], greeting: 'தமிழ் மொழிக்கு மாற்றப்பட்டது. உங்களுக்கு எப்படி உதவலாம்?' },
    { name: 'Kannada', code: 'kn-IN', aliases: ['kannada', 'ಕನ್ನಡ'], greeting: 'ಕನ್ನಡ ಭಾಷೆಗೆ ಬದಲಾಯಿಸಲಾಗಿದೆ. ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?' },
    { name: 'Malayalam', code: 'ml-IN', aliases: ['malayalam', 'മലയാളം'], greeting: 'മലയാളം ഭാഷയിലേക്ക് മാറ്റിയിരിക്കുന്നു. എങ്ങനെ സഹായിക്കാം?' },
    { name: 'Bengali', code: 'bn-IN', aliases: ['bengali', 'bangla', 'বাংলা'], greeting: 'বাংলা ভাষায় পরিবর্তন করা হয়েছে। আমি আপনাকে কীভাবে সাহায্য করতে পারি?' },
    { name: 'Marathi', code: 'mr-IN', aliases: ['marathi', 'मराठी'], greeting: 'मराठी भाषेत बदलले आहे. मी तुम्हाला कशी मदत करू शकतो?' },
    { name: 'Gujarati', code: 'gu-IN', aliases: ['gujarati', 'ગુજરાતી'], greeting: 'ગુજરાતી ભાષામાં બદલાઈ ગયું છે. હું તમને કેવી રીતે મદદ કરી શકું?' },
    { name: 'Punjabi', code: 'pa-IN', aliases: ['punjabi', 'ਪੰਜਾਬੀ'], greeting: 'ਪੰਜਾਬੀ ਭਾਸ਼ਾ ਵਿੱਚ ਬਦਲ ਦਿੱਤਾ ਗਿਆ ਹੈ। ਮੈਂ ਤੁਹਾਡੀ ਕਿਵੇਂ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ?' },
    { name: 'Urdu', code: 'ur-PK', aliases: ['urdu', 'اردو'], greeting: 'زبان اردو میں تبدیل کر دی گئی ہے۔ میں آپ کی کیا مدد کر سکتا ہوں؟' },
    { name: 'Odia', code: 'or-IN', aliases: ['odia', 'oriya'] },
    { name: 'Assamese', code: 'as-IN', aliases: ['assamese'] },
    { name: 'Sanskrit', code: 'sa-IN', aliases: ['sanskrit'] },
    { name: 'Nepali', code: 'ne-NP', aliases: ['nepali'] },
    { name: 'Sinhala', code: 'si-LK', aliases: ['sinhala'] },
    { name: 'Spanish', code: 'es-ES', aliases: ['spanish', 'espanol', 'español'], greeting: 'He cambiado al español. ¿En qué puedo ayudarte?' },
    { name: 'French', code: 'fr-FR', aliases: ['french', 'francais', 'français'], greeting: 'Langue changée en français. Comment puis-je vous aider ?' },
    { name: 'German', code: 'de-DE', aliases: ['german', 'deutsch'], greeting: 'Auf Deutsch umgestellt. Wie kann ich dir helfen?' },
    { name: 'Japanese', code: 'ja-JP', aliases: ['japanese', 'nihongo', '日本語'], greeting: '日本語に切り替えました。何かお手伝いできますか？' },
    { name: 'Korean', code: 'ko-KR', aliases: ['korean', 'hangul', '한국어'], greeting: '한국어로 변경되었습니다. 무엇을 도와드릴까요?' },
    { name: 'Chinese', code: 'zh-CN', aliases: ['chinese', 'mandarin', '中文'], greeting: '已切换为中文。请问有什么可以帮您？' },
    { name: 'Cantonese', code: 'zh-HK', aliases: ['cantonese'] },
    { name: 'Arabic', code: 'ar-SA', aliases: ['arabic', 'العربية'], greeting: 'تم التبديل إلى اللغة العربية. كيف يمكنني مساعدتك؟' },
    { name: 'Russian', code: 'ru-RU', aliases: ['russian', 'русский'], greeting: 'Язык переключён на русский. Чем я могу помочь?' },
    { name: 'Portuguese', code: 'pt-BR', aliases: ['portuguese', 'portugues'], greeting: 'Idioma alterado para português. Como posso ajudar?' },
    { name: 'Italian', code: 'it-IT', aliases: ['italian', 'italiano'], greeting: 'Lingua cambiata in italiano. Come posso aiutarti?' },
    { name: 'Dutch', code: 'nl-NL', aliases: ['dutch', 'nederlands'] },
    { name: 'Turkish', code: 'tr-TR', aliases: ['turkish', 'turkce'] },
    { name: 'Thai', code: 'th-TH', aliases: ['thai'] },
    { name: 'Vietnamese', code: 'vi-VN', aliases: ['vietnamese'] },
    { name: 'Indonesian', code: 'id-ID', aliases: ['indonesian', 'bahasa indonesia'] },
    { name: 'Malay', code: 'ms-MY', aliases: ['malay', 'bahasa melayu'] },
    { name: 'Filipino', code: 'fil-PH', aliases: ['filipino', 'tagalog'] },
    { name: 'Polish', code: 'pl-PL', aliases: ['polish'] },
    { name: 'Ukrainian', code: 'uk-UA', aliases: ['ukrainian'] },
    { name: 'Swedish', code: 'sv-SE', aliases: ['swedish'] },
    { name: 'Norwegian', code: 'nb-NO', aliases: ['norwegian'] },
    { name: 'Danish', code: 'da-DK', aliases: ['danish'] },
    { name: 'Finnish', code: 'fi-FI', aliases: ['finnish'] },
    { name: 'Greek', code: 'el-GR', aliases: ['greek'] },
    { name: 'Hebrew', code: 'he-IL', aliases: ['hebrew'] },
    { name: 'Persian', code: 'fa-IR', aliases: ['persian', 'farsi'] },
    { name: 'Swahili', code: 'sw-KE', aliases: ['swahili'] },
    { name: 'Czech', code: 'cs-CZ', aliases: ['czech'] },
    { name: 'Romanian', code: 'ro-RO', aliases: ['romanian'] },
    { name: 'Hungarian', code: 'hu-HU', aliases: ['hungarian'] },
    { name: 'Slovak', code: 'sk-SK', aliases: ['slovak'] },
    { name: 'Bulgarian', code: 'bg-BG', aliases: ['bulgarian'] },
    { name: 'Croatian', code: 'hr-HR', aliases: ['croatian'] },
    { name: 'Serbian', code: 'sr-RS', aliases: ['serbian'] },
    { name: 'Catalan', code: 'ca-ES', aliases: ['catalan'] },
    { name: 'Afrikaans', code: 'af-ZA', aliases: ['afrikaans'] },
    { name: 'Zulu', code: 'zu-ZA', aliases: ['zulu'] },
    { name: 'Amharic', code: 'am-ET', aliases: ['amharic'] },
    { name: 'Burmese', code: 'my-MM', aliases: ['burmese', 'myanmar'] },
    { name: 'Khmer', code: 'km-KH', aliases: ['khmer', 'cambodian'] },
    { name: 'Kazakh', code: 'kk-KZ', aliases: ['kazakh'] },
    { name: 'Uzbek', code: 'uz-UZ', aliases: ['uzbek'] },
    { name: 'Georgian', code: 'ka-GE', aliases: ['georgian'] },
    { name: 'Icelandic', code: 'is-IS', aliases: ['icelandic'] },
    { name: 'Irish', code: 'ga-IE', aliases: ['irish'] },
    { name: 'Latin', code: 'la', aliases: ['latin'] }
  ];

  const RESERVED_NON_LANGS = new Set([
    'child', 'teen', 'adult', 'standard', 'study', 'bro', 'stage',
    'panic', 'shield', 'offline', 'online', 'dark', 'light', 'quiz',
    'document', 'documents', 'max', 'me', 'you', 'him', 'her', 'us',
    'key', 'model', 'pin', 'backup', 'default', 'normal'
  ]);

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

  /* ---- Non-Destructive Multilingual TTS Engine (Preserves voice-out.js Orb UI) ---- */
  function installMultilingualTTS() {
    if (!('speechSynthesis' in window)) return;

    let cachedVoices = [];
    let isSpeakingNow = false;
    let speakRunId = 0;

    const refreshVoices = () => {
      cachedVoices = window.speechSynthesis.getVoices() || [];
    };
    refreshVoices();
    window.speechSynthesis.onvoiceschanged = refreshVoices;

    function pickBestVoice(langCode) {
      if (!cachedVoices.length) refreshVoices();
      const target = String(langCode || 'en-IN').toLowerCase();
      const base = target.split('-')[0];

      // 1. Exact match (prefer Google / Natural voices)
      const exact = cachedVoices.filter((v) => v.lang.toLowerCase() === target);
      if (exact.length) {
        return exact.find((v) => /google|natural/i.test(v.name)) || exact[0];
      }
      // 2. Prefix match (e.g. te-IN matches te, es-ES matches es-MX)
      const prefix = cachedVoices.filter((v) => v.lang.toLowerCase().startsWith(`${base}-`) || v.lang.toLowerCase() === base);
      if (prefix.length) {
        return prefix.find((v) => /google|natural/i.test(v.name)) || prefix[0];
      }
      return null;
    }

    function splitIntoChunks(text) {
      const clean = String(text || '').replace(/\s+/g, ' ').trim();
      if (!clean) return [];
      const rawSentences = clean.match(/[^.!?\u0964\u3002\u061f]+[.!?\u0964\u3002\u061f]*\s*/g) || [clean];
      const chunks = [];
      let buf = '';
      for (const s of rawSentences) {
        if ((buf + s).length > 180 && buf.trim()) {
          chunks.push(buf.trim());
          buf = s;
        } else {
          buf += s;
        }
      }
      if (buf.trim()) chunks.push(buf.trim());
      return chunks;
    }

    const origStop = window.MAX_VOICE?.stop?.bind(window.MAX_VOICE);

    function stopAll() {
      speakRunId += 1;
      isSpeakingNow = false;
      try { window.speechSynthesis.cancel(); } catch (_) {}
      try { origStop?.(); } catch (_) {}
      if (!window.MAX_VOICE_IN?.isActive?.()) {
        window.MAX_UI?.setState(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
      }
    }

    function speakMultilingual(text, forcedLangCode) {
      const clean = String(text || '').trim();
      if (!clean) return;

      stopAll();
      const runId = speakRunId;
      const lang = window.MAX_AI?.getLanguage?.() || { name: 'English', code: 'en-IN' };
      const langCode = forcedLangCode || lang.code || 'en-IN';
      const voice = pickBestVoice(langCode);
      const chunks = splitIntoChunks(clean);
      if (!chunks.length) return;

      isSpeakingNow = true;
      window.MAX_UI?.setState('speaking');

      const speakNext = (idx) => {
        if (runId !== speakRunId) return;
        if (idx >= chunks.length) {
          isSpeakingNow = false;
          if (!window.MAX_VOICE_IN?.isActive?.()) {
            window.MAX_UI?.setState(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
          }
          return;
        }

        const utter = new SpeechSynthesisUtterance(chunks[idx]);
        utter.lang = voice ? voice.lang : langCode;
        if (voice) utter.voice = voice;
        utter.rate = 1.0;
        utter.pitch = 1.0;
        utter.onend = () => speakNext(idx + 1);
        utter.onerror = () => speakNext(idx + 1);

        try {
          window.speechSynthesis.speak(utter);
        } catch (_) {
          isSpeakingNow = false;
          window.MAX_UI?.setState(window.MAX_SHIELD?.isActive ? 'shield' : 'idle');
        }
      };

      speakNext(0);
    }

    window.MAX_VOICE = Object.assign(window.MAX_VOICE || {}, {
      speak: speakMultilingual,
      stop: stopAll,
      isSpeaking: () => isSpeakingNow || window.speechSynthesis.speaking
    });
  }

  function say(text, sender, forcedLangCode) {
    if (!text) return;
    window.MAX_UI?.addMessage(sender || 'max', text);
    window.MAX_VOICE?.speak(text, forcedLangCode);
  }

  /* ---- Language Switch Command Matcher (Works for EVERY World Language) ---- */
  function matchLanguageSwitch(cleanText) {
    const lower = cleanText.toLowerCase().trim();

    if (lower === 'reset language' || lower === 'default language') {
      return WORLD_LANGUAGES[0];
    }

    let candidate = '';

    // Patterns: "change to telugu", "chnage language to hindi", "talk to japanese", "speak in spanish"
    const p1 = lower.match(
      /^(?:please\s+)?(?:change|chnage|switch|set|convert|talk|speak|reply|respond|chat)\s+(?:my\s+)?(?:language\s+)?(?:to|in|into|with)?\s*([a-z\u00C0-\u024F\u0900-\u0D7F\u3000-\u9FFF\uAC00-\uD7AF\u0600-\u06FF\s-]{2,28}?)(?:\s+language|\s+mode)?$/i
    );
    if (p1) candidate = p1[1].trim();

    // Regional / Tenglish / Hinglish patterns: "telugu lo matladu", "hindi mein baat karo", "tamil la pesu"
    if (!candidate) {
      const p2 = lower.match(
        /^([a-z\u00C0-\u024F\u0900-\u0D7F\s-]{2,24}?)\s+(?:lo\s+(?:matladu|matladandi|cheppu|cheppandi|talk|speak)|mein\s+(?:baat\s+karo|bolo|batao)|me\s+(?:baat\s+karo|bolo)|la\s+(?:pesu|pesunga)|language)$/i
      );
      if (p2) candidate = p2[1].trim();
    }

    // Exact "<language> mode" only if it's a known language (e.g., "tenglish mode", "telugu mode")
    if (!candidate) {
      const p3 = lower.match(/^([a-z\s-]{3,20})\s+mode$/i);
      if (p3) {
        const hit = WORLD_LANGUAGES.find((l) => l.aliases.includes(p3[1].trim()));
        if (hit) return hit;
      }
    }

    if (!candidate) return null;

    // Strip helper filler words
    candidate = candidate.replace(/^(?:the|a|an|my|in|to|language)\s+/i, '').trim();
    if (!candidate || RESERVED_NON_LANGS.has(candidate)) return null;

    // 1. Exact alias match in 60+ World Languages table
    const found = WORLD_LANGUAGES.find(
      (l) => l.name.toLowerCase() === candidate || l.aliases.includes(candidate)
    );
    if (found) return found;

    // 2. Dynamic support for ANY other world language (e.g., "talk in Bhojpuri", "change to Esperanto")
    const isExplicitLangCommand = /\b(language|change|chnage|switch|speak\s+in|talk\s+in|talk\s+to)\b/i.test(lower);
    if (isExplicitLangCommand && /^[a-zA-Z\s-]{3,22}$/.test(candidate) && candidate.split(/\s+/).length <= 2) {
      const titleName = candidate.replace(/\b\w/g, (c) => c.toUpperCase());
      return { name: titleName, code: 'en-US', greeting: '' };
    }

    return null;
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
      'km->m': val * 1000, 'm->km': val / 1000, 'm->cm': val * 100, 'cm->m': val / 100,
      'kg->g': val * 1000, 'g->kg': val / 1000, 'c->f': (val * 9) / 5 + 32, 'f->c': ((val - 32) * 5) / 9,
      'hr->min': val * 60, 'min->hr': val / 60, 'mb->kb': val * 1024, 'kb->mb': val / 1024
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
      try { window.MaxDeviceBridge.setTimer(secs, label); } catch (_) {}
    }
    activeTimerId = setTimeout(() => {
      activeTimerId = null;
      const doneMsg = `${label} complete!`;
      window.MAX_UI?.addMessage('alert', doneMsg);
      window.MAX_VOICE?.speak(doneMsg);
    }, secs * 1000);

    const display = secs >= 60 ? `${Math.round(secs / 60)} minute(s)` : `${secs} second(s)`;
    return `${label} started for ${display}.`;
  }

  function checkOfflineDeviceAction(lower) {
    const checkAllow = (action) => {
      const verdict = window.MAX_AGE_POLICY?.isDeviceActionAllowed?.(action);
      if (verdict && !verdict.allowed) return { blocked: true, msg: verdict.reason };
      return { blocked: false };
    };

    const bridge = window.MaxDeviceBridge;

    if (lower.includes('flashlight') || lower.includes('torch')) {
      const on = !/\boff\b/.test(lower);
      if (bridge?.setTorch) { bridge.setTorch(on); return `Flashlight turned ${on ? 'ON' : 'OFF'} offline.`; }
      return `Offline router matched: Flashlight ${on ? 'ON' : 'OFF'}. (Connect Android APK bridge for hardware torch.)`;
    }
    if (lower.includes('volume up') || lower.includes('increase volume')) {
      if (bridge?.adjustVolume) { bridge.adjustVolume('up'); return 'Volume increased.'; }
      return 'Offline router matched: Volume UP (requires Android APK bridge).';
    }
    if (lower.includes('volume down') || lower.includes('decrease volume')) {
      if (bridge?.adjustVolume) { bridge.adjustVolume('down'); return 'Volume decreased.'; }
      return 'Offline router matched: Volume DOWN (requires Android APK bridge).';
    }
    if (lower.includes('mute volume') || lower === 'mute') {
      if (bridge?.adjustVolume) { bridge.adjustVolume('mute'); return 'Device muted.'; }
      return 'Offline router matched: Mute (requires Android APK bridge).';
    }
    if (lower.includes('brightness')) {
      const numMatch = lower.match(/\d{1,3}/);
      const val = numMatch ? Math.min(100, Number(numMatch[0])) : lower.includes('low') ? 20 : 90;
      if (bridge?.setBrightness) { bridge.setBrightness(val); return `Brightness set to ${val} percent.`; }
      return `Offline router matched: Brightness ${val}% (requires Android APK bridge).`;
    }
    if (lower.includes('open camera')) {
      if (bridge?.openCamera) { bridge.openCamera(); return 'Opening camera offline.'; }
      return 'Offline router matched: Open Camera (available inside Android APK).';
    }
    if (lower.includes('battery')) {
      if (bridge?.getBattery) return `Battery level is ${bridge.getBattery()} percent.`;
      if (typeof navigator.getBattery === 'function') {
        navigator.getBattery().then((b) => {
          say(`Battery level is ${Math.round(b.level * 100)} percent${b.charging ? ' and charging.' : '.'}`);
        }).catch(() => say('Battery info unavailable here.'));
        return '__ASYNC__';
      }
      return 'Battery info unavailable in this browser.';
    }
    if (lower.includes('wifi') || lower.includes('wi-fi') || lower.includes('bluetooth')) {
      if (bridge?.openConnectivityPanel) { bridge.openConnectivityPanel(); return 'Opening connectivity panel.'; }
      return 'Offline router matched: Connectivity panel (available inside Android APK).';
    }
    if (lower.includes('go home') || lower.includes('home screen')) {
      if (bridge?.performGlobalAction) { bridge.performGlobalAction('home'); return 'Returning home.'; }
      return 'Offline router matched: Home action (requires Android Accessibility bridge).';
    }
    if (lower.includes('go back')) {
      if (bridge?.performGlobalAction) { bridge.performGlobalAction('back'); return 'Going back.'; }
      return 'Offline router matched: Back action (requires Android Accessibility bridge).';
    }
    if (lower.startsWith('set alarm')) {
      if (bridge?.setAlarm) { bridge.setAlarm(lower.replace('set alarm', '').trim(), 'M.A.X. Alarm'); return 'Alarm request sent offline.'; }
      return 'Offline router matched: Set Alarm (available inside Android APK).';
    }
    if (lower.includes('pomodoro') || lower.includes('25 minute timer')) {
      return startLocalTimer(25 * 60, 'Pomodoro focus timer');
    }
    const timerMatch = lower.match(/(?:set|start)\s+(?:a\s+)?timer\s+(?:for\s+)?(\d+)\s*(second|sec|s|minute|min|m)/);
    if (timerMatch) {
      const amount = Number(timerMatch[1]);
      return startLocalTimer(timerMatch[2].startsWith('m') ? amount * 60 : amount, 'Timer');
    }

    const callMatch = lower.match(/^call\s+(.+)/);
    if (callMatch) {
      const gate = checkAllow('call');
      if (gate.blocked) return `__ALERT__${gate.msg}`;
      if (bridge?.dialOrSms) { bridge.dialOrSms('call', callMatch[1].trim(), ''); return `Dialing ${callMatch[1].trim()}.`; }
      return `Offline router matched: Call ${callMatch[1].trim()} (works in Android APK).`;
    }
    const smsMatch = lower.match(/^sms\s+(\S+)\s*(.*)/);
    if (smsMatch) {
      const gate = checkAllow('sms');
      if (gate.blocked) return `__ALERT__${gate.msg}`;
      if (bridge?.dialOrSms) { bridge.dialOrSms('sms', smsMatch[1], smsMatch[2] || ''); return `Preparing SMS to ${smsMatch[1]}.`; }
      return `Offline router matched: SMS to ${smsMatch[1]} (works in Android APK).`;
    }
    const openMatch = lower.match(/^open\s+([a-z0-9\s]{2,25})$/);
    if (openMatch && !openMatch[1].includes('document')) {
      const appName = openMatch[1].trim();
      const gate = checkAllow('open_app');
      if (gate.blocked) return `__ALERT__${gate.msg}`;
      if (bridge?.openApp) { bridge.openApp(appName); return `Opening ${appName} offline.`; }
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

    const sanitized = window.MAX_SHIELD?.sanitizeInput(raw) || { cleanText: raw };
    const cleanText = sanitized.cleanText;
    if (!cleanText) return;
    const lower = cleanText.toLowerCase();

    // Secret config commands
    const keyMatch = cleanText.match(/^set\s+key\s+(\S+)$/i);
    if (keyMatch) {
      window.MAX_AI?.setApiKey(keyMatch[1]);
      window.MAX_UI?.addMessage('max', 'API key saved safely on this device.');
      window.MAX_VOICE?.speak('API key saved safely.');
      return;
    }
    const backupMatch = cleanText.match(/^set\s+backup\s+(\S+)$/i);
    if (backupMatch) {
      const res = window.MAX_AI?.addBackupKey(backupMatch[1]);
      say(res?.message || 'Backup key handler unavailable.', res?.ok ? 'max' : 'alert');
      return;
    }
    if (lower === 'show keys') {
      say(window.MAX_AI?.getKeySummary?.() || 'No keys saved.');
      return;
    }
    if (lower === 'clear key') {
      window.MAX_AI?.clearApiKey();
      say('Local API keys cleared. Global Cloud Proxy remains active.');
      return;
    }
    const modelMatch = cleanText.match(/^set\s+model\s+(\S+)$/i);
    if (modelMatch) {
      window.MAX_AI?.setModel(modelMatch[1]);
      say(`AI model updated to ${modelMatch[1]}.`);
      return;
    }
    if (lower === 'show model') {
      say(`Active AI model is ${window.MAX_AI?.getModel?.() || 'not set'}.`);
      return;
    }

    const pwMatch = cleanText.match(/^check\s+password\s+(.+)$/i);
    if (pwMatch) {
      window.MAX_UI?.addMessage('user', 'check password [HIDDEN]');
      const res = window.MAX_SHIELD.checkPasswordStrength(pwMatch[1]);
      const tipStr = res.tips.length ? ` Tips: ${res.tips.join(' ')}` : ' Great password hygiene.';
      say(`Offline password audit: ${res.rating}, entropy ${res.entropy} bits, estimated crack time ${res.crackTime}.${tipStr}`);
      return;
    }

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

    // Echo user message (with privacy scrubbing)
    const preScrub = window.MAX_SHIELD?.scrubPrivacy(cleanText) || { cleanText, scrubbedCount: 0 };
    window.MAX_UI?.addMessage('user', preScrub.scrubbedCount > 0 ? preScrub.cleanText : cleanText);

    // Panic Lockdown
    if (lower.includes('lockdown') || lower.includes('panic mode') || lower === 'panic') {
      window.MAX_SHIELD?.triggerLockdown();
      return;
    }

    // Age Policy & Current Language status
    if (lower.includes('age policy') || lower === 'current mode') {
      const tier = window.MAX_AGE_POLICY?.getTier?.() || 'adult';
      const locked = window.MAX_AGE_POLICY?.isShieldLocked?.() ? 'locked ON' : 'toggleable';
      say(`Active safety tier is ${tier.toUpperCase()}. AI Shield is ${locked}.`);
      return;
    }
    if (lower === 'current language' || lower === 'show language' || lower === 'which language') {
      const lang = window.MAX_AI?.getLanguage?.() || { name: 'English', code: 'en-IN' };
      say(`Active language is ${lang.name} (${lang.code}). Say "talk in Telugu", "change to Hindi", or any world language to switch.`);
      return;
    }

    // Shield Mode & Persona Mood commands
    const mentionsShield = lower.includes('shield');
    if (mentionsShield && /\b(off|deactivate|disable)\b/.test(lower)) {
      const ok = window.MAX_SHIELD?.setActive(false);
      if (ok) say('AI Shield Mode deactivated.');
      return;
    }
    if (mentionsShield && /\b(on|activate|enable|start)\b/.test(lower)) {
      window.MAX_SHIELD?.setActive(true);
      say('AI Shield Mode active. Session theme shifted to Emerald.');
      return;
    }
    if (lower === 'study mode' || lower === 'switch to study mode') { switchMood('study'); return; }
    if (lower === 'bro mode' || lower === 'switch to bro mode') { switchMood('bro'); return; }
    if (lower === 'stage mode' || lower === 'switch to stage mode') { switchMood('stage'); return; }

    // Global World-Language Switcher (e.g., "talk in Telugu", "change to Japanese", "Hindi lo matladu")
    const targetLang = matchLanguageSwitch(cleanText);
    if (targetLang) {
      window.MAX_AI?.setLanguage(targetLang.name, targetLang.code);
      if (targetLang.greeting) {
        say(targetLang.greeting, 'max', targetLang.code);
      } else {
        const dynamicGreeting = await window.MAX_AI?.ask(
          `Greet the user in 1 short sentence in ${targetLang.name} confirming you now speak ${targetLang.name} and asking how you can help.`
        );
        say(dynamicGreeting || `Switched to ${targetLang.name}.`, 'max', targetLang.code);
      }
      return;
    }

    // Active Dictation / Template Flow
    if (window.MAX_DOCS?.isDictating?.()) {
      const reply = window.MAX_DOCS.handleDictationInput(cleanText);
      if (reply) say(reply);
      return;
    }

    // Assistive Offline Docs Triggers
    if (lower.includes('create a new document') || lower === 'new document' || lower === 'start dictation') {
      const msg = window.MAX_DOCS?.createDocument();
      say(msg || 'Add offline-docs.js to index.html to enable Assistive Docs.', msg ? 'max' : 'alert');
      return;
    }
    if (lower === 'open documents' || lower === 'open document' || lower === 'show document') {
      if (window.MAX_DOCS) { window.MAX_DOCS.open(); say('Opened offline document workspace.'); }
      else say('Add offline-docs.js to index.html first.', 'alert');
      return;
    }
    if (/(leave letter|medical note|shopping list|emergency contact card)/i.test(lower)) {
      const msg = window.MAX_DOCS?.startTemplate(lower);
      if (msg) { say(msg); return; }
    }

    // Quiz Battle Active Answer Handling
    if (quizState) {
      if (lower.includes('stop quiz') || lower === 'exit quiz') {
        quizState = null;
        say('Quiz ended.');
        return;
      }
      const item = quizState.items[quizState.index];
      const pick = lower.match(/\b([abc])\b/)?.[1];
      const isRight = pick === item.answer || (item.keywords || []).some((kw) => lower.includes(kw));

      window.MAX_UI?.addMessage('max', isRight ? 'Correct answer bro!' : `Nice try! Correct option is ${item.answer.toUpperCase()}.`);
      if (isRight) quizState.score += 1;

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

    // URL Security Scan + Age Policy Link Filter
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

    // Offline Device Control Router
    const deviceRes = checkOfflineDeviceAction(lower);
    if (deviceRes === '__ASYNC__') return;
    if (deviceRes) {
      if (deviceRes.startsWith('__ALERT__')) say(deviceRes.replace('__ALERT__', ''), 'alert');
      else say(deviceRes);
      return;
    }

    // Local Utilities
    const calcReply = safeCalculate(cleanText);
    if (calcReply) { say(calcReply); return; }

    const unitReply = convertUnits(lower);
    if (unitReply) { say(unitReply); return; }

    if (lower.includes('start quiz') || lower.includes('quiz battle') || lower === 'quiz') {
      quizState = { items: getQuizBank().slice(0, 3), index: 0, score: 0 };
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
        if (faq.reply || faq.answer) { say(faq.reply || faq.answer); return; }
      }
    }

    // Privacy Alert -> Cloud Multilingual AI
    if (preScrub.scrubbedCount > 0) {
      window.MAX_UI?.addMessage(
        'alert',
        `AI Shield redacted ${preScrub.scrubbedCount} sensitive phone/ID value(s) before calling AI.`
      );
    }

    const aiReply = await window.MAX_AI?.ask(preScrub.cleanText);
    say(aiReply || window.MAX_FALLBACK?.getReply(preScrub.cleanText, 'network_error'));
    void source;
  }

  document.addEventListener('DOMContentLoaded', () => {
    installMultilingualTTS();

    // Restore saved language into Voice Input immediately
    const savedLang = window.MAX_AI?.getLanguage?.();
    if (savedLang?.code) {
      window.MAX_VOICE_IN?.setLang?.(savedLang.code);
    }

    const micBtn = document.getElementById('mic-btn');
    const stopBtn = document.getElementById('stop-btn');
    const shieldBtn = document.getElementById('shield-toggle');
    const sendBtn = document.getElementById('send-btn');
    const inputEl = document.getElementById('manual-input');

    micBtn?.addEventListener('click', () => {
      window.MAX_VOICE_IN?.toggle();
    });

    // Also let users tap the big glowing center Orb directly to talk
    const orbTarget = document.querySelector('#orb-canvas, .orb-core, .orb-stage');
    if (orbTarget && orbTarget !== micBtn) {
      orbTarget.style.cursor = 'pointer';
      orbTarget.addEventListener('click', () => {
        window.MAX_VOICE_IN?.toggle();
      });
    }

    stopBtn?.addEventListener('click', () => {
      window.MAX_VOICE_IN?.stop?.();
      window.MAX_VOICE?.stop?.();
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

    document.querySelectorAll('#mood-selector .mood-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mood = btn.dataset.mood || 'study';
        window.MAX_UI?.addAuditLog(`Persona switched to ${mood.toUpperCase()} mode.`, 'safe');
      });
    });

    window.MAX_VOICE_IN?.onCommand((transcript, source) => {
      handleInput(transcript, source);
    });

    window.MAX_UI?.addAuditLog(`M.A.X. v2.1 Multilingual Voice Router ready (${savedLang?.name || 'English'}).`, 'safe');
  });
})();