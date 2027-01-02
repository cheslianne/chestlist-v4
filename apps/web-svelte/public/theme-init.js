// Runs before first paint so a saved theme or Warm Dark never flashes. Kept out of index.html for the CSP.
(function () {
  try {
    var root = document.documentElement;
    var theme = window.localStorage.getItem('chestlist_theme');
    var mode = window.localStorage.getItem('chestlist_color_mode');
    if (/^(blush-espresso|pistachio-cream|honeybee-amber|sakura-blossom)$/.test(theme || '')) {
      root.setAttribute('data-theme', theme);
    }
    if (mode === 'dark' || mode === 'light') {
      root.setAttribute('data-mode', mode);
      var meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.setAttribute('content', mode);
    }
  } catch (e) {
    // Storage is blocked: the default theme stays.
  }
})();
