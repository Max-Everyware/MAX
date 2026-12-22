/* Lightweight Day/Night theme bridge used by MAX_UI. */
(function () {
  'use strict';

  function setTheme(themeName) {
    const isNight = themeName === 'night' || themeName === 'dark';
    const theme = isNight ? 'night' : 'day';
    document.body.classList.toggle('theme-dark', isNight);
    try { window.localStorage.setItem('MAX_THEME', theme); } catch (_) {}

    const button = document.getElementById('theme-toggle-btn');
    if (button) {
      button.textContent = isNight ? '☀️' : '🌙';
      button.title = isNight ? 'Switch to Day Aero' : 'Switch to Night Aero';
      button.setAttribute('aria-label', button.title);
    }

    return theme;
  }

  function toggleTheme() {
    return setTheme(document.body.classList.contains('theme-dark') ? 'day' : 'night');
  }

  window.MAX_AERO = { setTheme, toggleTheme };
})();
