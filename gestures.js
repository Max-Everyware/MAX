/* M.A.X. v3.0 — Real-Time Hand Gesture Controller (MediaPipe Hands — APK-Safe Zero Lag Lite Mode) */

(function () {
  'use strict';

  let running = false;
  let sendingFrame = false;
  let stream = null;
  let hands = null;
  let rafId = null;
  let lastFrameTs = 0;
  let lastActionTs = 0;
  let stableGesture = '';
  let stableCount = 0;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
      const s = document.createElement('script');
      s.src = src;
      s.crossOrigin = 'anonymous';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function setBadge(text) {
    const el = document.getElementById('gesture-badge');
    if (el) el.textContent = text;
  }

  function updateToggleBtn() {
    const btn = document.getElementById('gesture-toggle-btn');
    if (btn) {
      btn.textContent = `✋ Hand Gestures: ${running ? 'On' : 'Off'}`;
      btn.classList.toggle('active', running);
    }
  }

  function classifyHand(lm) {
    const indexUp = lm[8].y < lm[6].y - 0.02;
    const middleUp = lm[12].y < lm[10].y - 0.02;
    const ringUp = lm[16].y < lm[14].y - 0.02;
    const pinkyUp = lm[20].y < lm[18].y - 0.02;
    const thumbUp = lm[4].y < lm[3].y - 0.03 && lm[4].y < lm[5].y;

    const fourCount = [indexUp, middleUp, ringUp, pinkyUp].filter(Boolean).length;

    if (fourCount === 4) return 'OPEN_PALM';
    if (indexUp && !middleUp && !ringUp && !pinkyUp) return 'POINT_UP';
    if (indexUp && middleUp && !ringUp && !pinkyUp) return 'PEACE';
    if (thumbUp && fourCount === 0) return 'THUMBS_UP';
    if (!thumbUp && fourCount === 0) return 'FIST';
    return '';
  }

  function triggerGestureAction(gesture) {
    const now = Date.now();
    if (now - lastActionTs < 2300) return;
    lastActionTs = now;

    if (gesture === 'POINT_UP') {
      setBadge('☝️ Listening...');
      window.MAX_UI?.addAuditLog('Gesture ☝️ -> Voice Listening ON', 'safe');
      window.MAX_VOICE_IN?.start?.();
    } else if (gesture === 'OPEN_PALM') {
      setBadge('✋ Stopped');
      window.MAX_UI?.addAuditLog('Gesture ✋ -> Voice Stopped', 'safe');
      window.MAX_VOICE?.stop?.();
      window.MAX_VOICE_IN?.stop?.();
    } else if (gesture === 'PEACE') {
      const nextMood = window.MAX_UI?.getActiveMood?.() === 'professional' ? 'personal' : 'professional';
      setBadge(`✌️ ${nextMood.toUpperCase()}`);
      document.querySelector(`#mood-selector button[data-mood="${nextMood}"]`)?.click();
      window.MAX_UI?.addAuditLog(`Gesture ✌️ -> ${nextMood.toUpperCase()} mode`, 'safe');
    } else if (gesture === 'THUMBS_UP') {
      setBadge('👍 Shield Toggled');
      document.getElementById('shield-toggle')?.click();
      window.MAX_UI?.addAuditLog('Gesture 👍 -> AI Shield toggled', 'safe');
    } else if (gesture === 'FIST') {
      setBadge('✊ New Chat');
      window.MAX_UI?.createNewSession?.(true);
      window.MAX_UI?.addAuditLog('Gesture ✊ -> New Chat opened', 'safe');
    }
  }

  async function start() {
    if (running) return;
    const pip = document.getElementById('gesture-pip');
    const video = document.getElementById('gesture-video');
    if (!pip || !video) return;

    if (!navigator.mediaDevices?.getUserMedia) {
      setBadge('Camera unavailable');
      window.MAX_UI?.addAuditLog('Camera needs HTTPS or Android APK camera permission.', 'danger');
      return;
    }

    pip.classList.remove('hidden');
    setBadge('⏳ Loading AI Vision...');

    try {
      await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js');
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 320, height: 240 },
        audio: false
      });
      video.srcObject = stream;
      await video.play();

      hands = new window.Hands({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
      });
      hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 0,
        minDetectionConfidence: 0.7,
        minTrackingConfidence: 0.65
      });

      hands.onResults((results) => {
        if (!running) return;
        const lm = results?.multiHandLandmarks?.[0];
        if (!lm) {
          stableGesture = '';
          stableCount = 0;
          setBadge('✋ Show hand...');
          return;
        }
        const g = classifyHand(lm);
        if (g && g === stableGesture) {
          stableCount += 1;
          if (stableCount === 4) triggerGestureAction(g);
        } else {
          stableGesture = g;
          stableCount = 1;
        }
      });

      running = true;
      sendingFrame = false;
      updateToggleBtn();
      setBadge('✋ Gestures Ready');
      window.MAX_UI?.addAuditLog('Hand Gestures Active (☝️ Talk | ✋ Stop | ✌️ Mode | 👍 Shield)', 'safe');

      const loop = async (ts) => {
        if (!running) return;
        if (!sendingFrame && hands && ts - lastFrameTs >= 100 && video.readyState >= 2) {
          lastFrameTs = ts;
          sendingFrame = true;
          try {
            await hands.send({ image: video });
          } catch (_) {
          } finally {
            sendingFrame = false;
          }
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    } catch (err) {
      setBadge('Camera blocked');
      window.MAX_UI?.addAuditLog(`Gesture camera error: ${err?.message || 'denied'}`, 'danger');
      stop();
    }
  }

  function stop() {
    running = false;
    sendingFrame = false;
    stableGesture = '';
    stableCount = 0;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    if (hands) { try { hands.close(); } catch (_) {} hands = null; }
    if (stream) { try { stream.getTracks().forEach((t) => t.stop()); } catch (_) {} stream = null; }
    const video = document.getElementById('gesture-video');
    if (video) {
      try { video.pause(); video.srcObject = null; } catch (_) {}
    }
    document.getElementById('gesture-pip')?.classList.add('hidden');
    updateToggleBtn();
  }

  function toggle(force) {
    const shouldRun = typeof force === 'boolean' ? force : !running;
    if (shouldRun) start();
    else stop();
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('gesture-toggle-btn')?.addEventListener('click', () => toggle());
    document.getElementById('gesture-pip-close')?.addEventListener('click', () => stop());
  });

  window.MAX_GESTURES = { start, stop, toggle, isRunning: () => running };
})();