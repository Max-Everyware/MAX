/* =========================================================
   M.A.X. v3.0 — Liquid Glass Interaction & Swell Engine
   Handles smooth button press, spring swell & tap ripple
   ========================================================= */

(function () {
  "use strict";

  const INTERACTIVE_SELECTOR = 'button, .btn, [role="button"], .icon-btn, .pill';

  function findTarget(el) {
    if (!el || typeof el.closest !== "function") return null;
    return el.closest(INTERACTIVE_SELECTOR);
  }

  function spawnRipple(x, y) {
    if (typeof x !== "number" || typeof y !== "number" || (x === 0 && y === 0)) return;
    const ring = document.createElement("span");
    ring.className = "lg-ripple-ring";
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    document.body.appendChild(ring);
    ring.addEventListener("animationend", () => ring.remove(), { once: true });
    // Safety cleanup
    setTimeout(() => {
      if (ring.parentNode) ring.remove();
    }, 600);
  }

  function triggerSwell(btn) {
    if (!btn || btn.disabled) return;
    btn.classList.remove("lg-pressing", "lg-swell");
    // Force reflow so rapid taps always replay the swell cleanly
    void btn.offsetWidth;
    btn.classList.add("lg-swell");
    btn.addEventListener(
      "animationend",
      () => btn.classList.remove("lg-swell"),
      { once: true }
    );
  }

  // Tactile cushion on touch / mouse down
  document.addEventListener(
    "pointerdown",
    (e) => {
      const btn = findTarget(e.target);
      if (!btn || btn.disabled) return;
      btn.classList.remove("lg-swell");
      btn.classList.add("lg-pressing");
      spawnRipple(e.clientX, e.clientY);
    },
    { passive: true }
  );

  // Spring liquid swell on release
  document.addEventListener(
    "pointerup",
    (e) => {
      const btn = findTarget(e.target);
      if (btn) triggerSwell(btn);
      document.querySelectorAll(".lg-pressing").forEach((el) => {
        if (el !== btn) el.classList.remove("lg-pressing");
      });
    },
    { passive: true }
  );

  // Clean cancel if finger slides off button
  document.addEventListener(
    "pointercancel",
    () => {
      document.querySelectorAll(".lg-pressing").forEach((el) => {
        el.classList.remove("lg-pressing");
      });
    },
    { passive: true }
  );
})();