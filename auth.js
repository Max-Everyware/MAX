/* =========================================================
   M.A.X. v3.0 — Private Encrypted Vault Auth (Zero-Error)
   Generates a unique deterministic Vault Key per User + PIN
   ========================================================= */

(function () {
  "use strict";

  const SESSION_KEY = "max_auth_session_v1";

  function safeGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function safeRemove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  }

  // Deterministic fallback hash if crypto.subtle is unavailable
  function fallbackHash(str) {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 =
      Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
      Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 =
      Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
      Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0))
      .toString(16)
      .padStart(16, "0");
  }

  async function generateVaultKey(username, pin) {
    const cleanUser = username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "");
    const raw = `max_v3::${cleanUser}::${pin.trim()}`;

    try {
      if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        const data = new TextEncoder().encode(raw);
        const hashBuffer = await window.crypto.subtle.digest("SHA-256", data);
        const hashHex = Array.from(new Uint8Array(hashBuffer))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("")
          .slice(0, 20);
        return `u_${cleanUser}_${hashHex}`;
      }
    } catch {
      // Fallback below if WebCrypto throws
    }

    return `u_${cleanUser}_${fallbackHash(raw)}`;
  }

  function getSession() {
    try {
      const raw = safeGet(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.vaultKey !== "string" || !parsed.vaultKey) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function saveSession(username, vaultKey) {
    return safeSet(
      SESSION_KEY,
      JSON.stringify({
        username: username.trim(),
        vaultKey,
        loggedInAt: Date.now(),
      })
    );
  }

  function logout() {
    safeRemove(SESSION_KEY);
    try {
      const keysToClear = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (!k) continue;
        const lower = k.toLowerCase();
        if (
          lower.includes("chat") ||
          lower.includes("history") ||
          lower.includes("message") ||
          lower.includes("max_msg") ||
          lower.includes("sync")
        ) {
          keysToClear.push(k);
        }
      }
      keysToClear.forEach((k) => safeRemove(k));
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  }

  function injectAuthOverlay() {
    if (document.getElementById("max-auth-overlay")) return;
    if (!document.head || !document.body) return;

    if (!document.getElementById("max-auth-styles")) {
      const style = document.createElement("style");
      style.id = "max-auth-styles";
      style.textContent = `
        #max-auth-overlay {
          position: fixed;
          inset: 0;
          z-index: 2147483647;
          background: radial-gradient(circle at 50% 18%, rgba(255, 255, 255, 0.07), #000000 68%);
          background-color: #000000;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif;
          color: #ffffff;
          backdrop-filter: blur(28px);
          -webkit-backdrop-filter: blur(28px);
        }
        .max-auth-card {
          width: 100%;
          max-width: 360px;
          padding: 32px 26px;
          border-radius: 28px;
          background: rgba(16, 16, 20, 0.78);
          border: 1px solid rgba(255, 255, 255, 0.13);
          box-shadow:
            0 24px 64px rgba(0, 0, 0, 0.9),
            inset 0 1px 0 rgba(255, 255, 255, 0.15);
          backdrop-filter: blur(30px);
          -webkit-backdrop-filter: blur(30px);
          display: flex;
          flex-direction: column;
          gap: 18px;
        }
        .max-auth-brand {
          text-align: center;
          margin-bottom: 4px;
        }
        .max-auth-brand h1 {
          margin: 0;
          font-size: 26px;
          font-weight: 700;
          letter-spacing: 5px;
          color: #ffffff;
        }
        .max-auth-brand p {
          margin: 6px 0 0;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.55);
          letter-spacing: 0.4px;
        }
        .max-auth-field {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .max-auth-field label {
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 1px;
          color: rgba(255, 255, 255, 0.55);
          padding-left: 4px;
        }
        .max-auth-input {
          width: 100%;
          box-sizing: border-box;
          padding: 13px 15px;
          border-radius: 16px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: #ffffff;
          font-size: 15px;
          outline: none;
          transition: border-color 0.2s ease, background 0.2s ease;
        }
        .max-auth-input:focus {
          border-color: rgba(255, 255, 255, 0.45);
          background: rgba(255, 255, 255, 0.09);
        }
        .max-auth-btn {
          margin-top: 6px;
          width: 100%;
          padding: 14px;
          border-radius: 18px;
          border: 1px solid rgba(255, 255, 255, 0.26);
          background: linear-gradient(180deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.07) 100%);
          color: #ffffff;
          font-size: 15px;
          font-weight: 600;
          letter-spacing: 0.6px;
          cursor: pointer;
          box-shadow:
            0 8px 24px rgba(0, 0, 0, 0.55),
            inset 0 1px 0 rgba(255, 255, 255, 0.35);
          backdrop-filter: blur(14px);
          -webkit-backdrop-filter: blur(14px);
          transition: transform 0.15s ease, opacity 0.2s ease;
        }
        .max-auth-btn:active {
          transform: scale(0.97);
        }
        .max-auth-btn:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }
        .max-auth-error {
          font-size: 12px;
          color: #ff6b6b;
          text-align: center;
          min-height: 16px;
        }
        .max-auth-hint {
          font-size: 11px;
          color: rgba(255, 255, 255, 0.42);
          text-align: center;
          line-height: 1.45;
        }
      `;
      document.head.appendChild(style);
    }

    const overlay = document.createElement("div");
    overlay.id = "max-auth-overlay";
    overlay.innerHTML = `
      <form class="max-auth-card" id="max-auth-form" autocomplete="off" novalidate>
        <div class="max-auth-brand">
          <h1>M.A.X.</h1>
          <p>Private Encrypted Cloud Vault</p>
        </div>

        <div class="max-auth-field">
          <label for="max-auth-user">Username</label>
          <input id="max-auth-user" class="max-auth-input" type="text" placeholder="e.g. purna" autocomplete="username" />
        </div>

        <div class="max-auth-field">
          <label for="max-auth-pin">Secret PIN / Password</label>
          <input id="max-auth-pin" class="max-auth-input" type="password" placeholder="Min 4 characters" autocomplete="current-password" />
        </div>

        <div class="max-auth-error" id="max-auth-error"></div>
        <button type="submit" class="max-auth-btn" id="max-auth-submit">Unlock Workspace</button>

        <div class="max-auth-hint">
          Use the same Username &amp; PIN on any device to sync your private chats securely.
        </div>
      </form>
    `;
    document.body.appendChild(overlay);

    const form = document.getElementById("max-auth-form");
    const userEl = document.getElementById("max-auth-user");
    const pinEl = document.getElementById("max-auth-pin");
    const errEl = document.getElementById("max-auth-error");
    const btnEl = document.getElementById("max-auth-submit");

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = (userEl.value || "").trim();
      const pin = (pinEl.value || "").trim();

      if (username.length < 3 || !/^[a-zA-Z0-9_-]+$/.test(username)) {
        errEl.textContent = "Username: min 3 letters/numbers (no spaces).";
        return;
      }
      if (pin.length < 4) {
        errEl.textContent = "PIN / Password must be at least 4 characters.";
        return;
      }

      errEl.textContent = "";
      btnEl.disabled = true;
      btnEl.textContent = "Unlocking...";

      try {
        const vaultKey = await generateVaultKey(username, pin);
        const saved = saveSession(username, vaultKey);
        if (!saved) {
          throw new Error("Storage unavailable");
        }
        window.location.reload();
      } catch {
        errEl.textContent = "Could not unlock workspace. Try again.";
        btnEl.disabled = false;
        btnEl.textContent = "Unlock Workspace";
      }
    });
  }

  // Public API for app.js / ai.js / Cloudflare KV Sync
  window.MAX_AUTH = Object.freeze({
    getSession,
    getUsername: () => getSession()?.username || "guest",
    getVaultKey: () => getSession()?.vaultKey || null,
    isLoggedIn: () => Boolean(getSession()?.vaultKey),
    logout,
  });

  // Auto-lock screen if not logged in
  if (!window.MAX_AUTH.isLoggedIn()) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", injectAuthOverlay, { once: true });
    } else {
      injectAuthOverlay();
    }
  }
})();