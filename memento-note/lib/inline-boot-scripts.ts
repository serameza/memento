/**
 * Boot scripts inlined in <head> (next/script triggers React 19's "scripts inside React components
 * are never executed" warning). They must stay synchronous and import-free.
 */

export const THEME_INIT_SCRIPT = `(function () {
  try {
    var root = document.documentElement;
    var fallback = root.getAttribute('data-server-theme') || 'auto';
    var defaultAccent = root.getAttribute('data-server-accent') || '#A47148';
    var stored = localStorage.getItem('theme-preference');
    // Signed in: the account theme wins over this device's cached choice.
    var fromAccount = root.getAttribute('data-theme-source') === 'account';
    var raw = fromAccount ? fallback : (stored || fallback);
    // Same mapping as normalizeThemeId (lib/apply-document-theme.ts): retired palettes → closest background.
    var legacy = { slate: 'light', sepia: 'light', sand: 'light', sunset: 'light', rose: 'light', green: 'light', blue: 'white', ocean: 'white', lavender: 'white', midnight: 'dark' };
    var allowed = { auto: 1, light: 1, white: 1, dark: 1, black: 1 };
    var theme = allowed[raw] ? raw : (legacy[raw] || 'auto');
    try {
      document.cookie = 'memento-theme=' + encodeURIComponent(theme) + '; path=/; max-age=31536000; SameSite=Lax';
      if (stored !== theme) localStorage.setItem('theme-preference', theme);
    } catch (e) {}
    var wantsDark = false;
    if (theme === 'auto') {
      wantsDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    } else if (theme === 'dark' || theme === 'black') {
      wantsDark = true;
    }
    if (wantsDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try { root.style.colorScheme = wantsDark ? 'dark' : 'light'; } catch (e) {}
    if (theme === 'white' || theme === 'black') root.setAttribute('data-theme', theme);
    else root.removeAttribute('data-theme');
    root.setAttribute('data-applied-theme', theme);
    var accentStored = localStorage.getItem('accent-color');
    var effectiveAccent = defaultAccent || accentStored || '#A47148';
    root.style.setProperty('--color-brand-accent', effectiveAccent);
    if (defaultAccent && accentStored !== defaultAccent) {
      try { localStorage.setItem('accent-color', defaultAccent); } catch (e) {}
    }
  } catch (e) {
    console.error('Theme script error', e);
  }
})();`

export const DIRECTION_INIT_SCRIPT = `(function () {
  try {
    var lang = localStorage.getItem('user-language');
    if (!lang) {
      var c = document.cookie.split(';').map(function (s) { return s.trim(); })
        .find(function (s) { return s.startsWith('user-language='); });
      if (c) lang = c.split('=')[1];
    }
    if (lang === 'fa' || lang === 'ar') {
      document.documentElement.dir = 'rtl';
      document.documentElement.lang = lang;
    }
  } catch (e) {}
})();`
