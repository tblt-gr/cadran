// Classic same-origin script of the document head: sets the theme before the first paint, with no
// inline script (CSP). It reads the mirrors written by src/lib/appearance.ts, which repeats these
// closed sets; theme.spec.ts keeps the two in step.
(function () {
  var themes = ['dark', 'light', 'system'];
  var accents = ['platine', 'azur', 'indigo', 'violet', 'orchidee', 'cyan'];
  function mirrored(key, set) {
    var value = null;
    try {
      value = window.localStorage.getItem(key);
    } catch {
      // Blocked storage: the defaults apply.
    }
    return set.indexOf(value) === -1 ? set[0] : value;
  }
  var theme = mirrored('cadran.theme', themes);
  if (theme === 'system') {
    theme =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark';
  }
  var root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.setAttribute('data-accent', mirrored('cadran.accent', accents));
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f4f4f6' : '#0a0a0b');
})();
