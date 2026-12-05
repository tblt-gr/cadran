import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCENTS, applyAppearance, initAppearance, THEMES } from './appearance';

const script = readFileSync('public/theme.js', 'utf8');
const firstPaint = () => new Function(script)();
const root = document.documentElement;
const shown = () => [root.dataset.theme, root.dataset.accent];

function systemPrefersLight(initial: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: initial,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal('matchMedia', () => query);
  return (next: boolean) => {
    query.matches = next;
    listeners.forEach((listener) => listener());
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
  applyAppearance('dark', 'platine');
});

describe('appearance', () => {
  it('paints the defaults without a mirror and ignores values outside the closed sets', () => {
    firstPaint();
    expect(shown()).toEqual(['dark', 'platine']);

    window.localStorage.setItem('cadran.theme', 'sepia');
    window.localStorage.setItem('cadran.accent', '"><style>');
    firstPaint();
    expect(shown()).toEqual(['dark', 'platine']);
  });

  it('mirrors a choice that the first paint script reads back', () => {
    for (const theme of THEMES) {
      for (const accent of ACCENTS) {
        applyAppearance(theme, accent);
        root.removeAttribute('data-theme');
        root.removeAttribute('data-accent');
        firstPaint();
        expect(shown()).toEqual([theme === 'system' ? 'dark' : theme, accent]);
      }
    }
  });

  it('follows the system preference live', () => {
    const change = systemPrefersLight(true);
    const stop = initAppearance();
    applyAppearance('system', 'azur');
    expect(shown()).toEqual(['light', 'azur']);

    change(false);
    expect(shown()).toEqual(['dark', 'azur']);

    applyAppearance('light', 'azur');
    change(false);
    expect(shown()).toEqual(['light', 'azur']);
    stop();
  });
});
