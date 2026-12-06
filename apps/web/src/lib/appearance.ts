/**
 * Theme and main colour (SET-005). The choice is stored with the workspace; this module writes it
 * on `<html>` and mirrors it in localStorage for the first paint, done by `public/theme.js` which
 * repeats these closed sets. Attributes are only ever written from them, never from stored text.
 */
export const THEMES = ['dark', 'light', 'system'] as const;
export const ACCENTS = ['platine', 'azur', 'indigo', 'violet', 'orchidee', 'cyan'] as const;

export type Theme = (typeof THEMES)[number];
export type Accent = (typeof ACCENTS)[number];

const THEME_MIRROR_KEY = 'cadran.theme';
const ACCENT_MIRROR_KEY = 'cadran.accent';

/** Fallback of the installed-app bar, which follows the field of the applied theme (`--bg-page`). */
const THEME_COLORS = { dark: '#0a0a0b', light: '#f4f4f6' };

function stored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function oneOf<T extends string>(set: readonly T[], value: string | null): T {
  return set.find((candidate) => candidate === value) ?? set[0]!;
}

let theme: Theme = oneOf(THEMES, stored(THEME_MIRROR_KEY));
let accent: Accent = oneOf(ACCENTS, stored(ACCENT_MIRROR_KEY));

function lightQuery(): MediaQueryList | null {
  return window.matchMedia?.('(prefers-color-scheme: light)') ?? null;
}

function paint(): void {
  const resolved = theme === 'system' ? (lightQuery()?.matches ? 'light' : 'dark') : theme;
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.accent = accent;
  // The light field is tinted by the accent: read it once the attributes apply.
  const field = window.getComputedStyle(root).getPropertyValue('--bg-page').trim();
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', field || THEME_COLORS[resolved]);
}

export function applyAppearance(nextTheme: string, nextAccent: string): void {
  theme = oneOf(THEMES, nextTheme);
  accent = oneOf(ACCENTS, nextAccent);
  try {
    window.localStorage.setItem(THEME_MIRROR_KEY, theme);
    window.localStorage.setItem(ACCENT_MIRROR_KEY, accent);
  } catch {
    // The choice still applies to this page view.
  }
  paint();
}

/** Paints the mirrored choice and follows the system preference live. Returns the unsubscription. */
export function initAppearance(): () => void {
  const query = lightQuery();
  query?.addEventListener('change', paint);
  paint();
  return () => query?.removeEventListener('change', paint);
}
