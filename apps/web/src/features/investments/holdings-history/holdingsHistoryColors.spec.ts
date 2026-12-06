import { readFileSync } from 'node:fs';
import type { HoldingsHistorySeries } from '@cadran/api-client';
import { describe, expect, it } from 'vitest';
import { ACCENT_STEPS, accentShade, seriesColors } from './holdingsHistoryColors';

function account(key: string, groupId: string | null): HoldingsHistorySeries {
  return { key, kind: 'ACCOUNT', label: key, accountId: key, primaryGroupId: groupId, values: [] };
}
function instrument(key: string): HoldingsHistorySeries {
  return { key, kind: 'INSTRUMENT', label: key, accountId: null, primaryGroupId: null, values: [] };
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(first: string, second: string): number {
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [
    number,
    number,
  ];
  return (high + 0.05) / (low + 0.05);
}

describe('seriesColors', () => {
  it('draws every account in the accent whatever its group, never in a group colour', () => {
    const colors = seriesColors([account('a', 'g1'), account('b', 'g1'), account('c', 'g2')]);

    expect(colors.get('a')).toBe('var(--accent)');
    for (const key of ['b', 'c']) {
      expect(colors.get(key)).toMatch(
        /^color-mix\(in srgb, var\(--accent\) \d+%, var\(--bg-surface-1\)\)$/,
      );
    }
    expect([...colors.values()].join('')).not.toMatch(/#/);
    expect(new Set(colors.values()).size).toBe(3);
  });

  it('draws a single account in the accent', () => {
    expect(seriesColors([account('a', 'g1')]).get('a')).toBe('var(--accent)');
  });

  it('steps down in fixed lightness steps, then starts over', () => {
    const lines = Array.from({ length: 6 }, (_, index) => account(`a${index}`, null));
    const colors = seriesColors(lines);
    const kept = lines.map((line) => /(\d+)%/.exec(colors.get(line.key)!)?.[1] ?? '100');

    expect(kept).toEqual(['100', '88', '78', '70', '100', '88']);
  });

  it('keeps every accent step at 3:1 on the plate for each theme and accent', () => {
    const css = readFileSync('src/styles/variables.css', 'utf8');
    const block = (selector: string) =>
      new RegExp(`(?:^|\\n)${selector.replace(/[[\]'.]/g, '\\$&')} \\{([^}]*)\\}`).exec(css)?.[1] ??
      '';
    const token = (text: string, name: string) =>
      new RegExp(`${name}: (#[0-9a-f]{6})`, 'i').exec(text)?.[1];
    const mix = (accent: string, plate: string, keep: number) =>
      '#' +
      [1, 3, 5]
        .map((i) => {
          const value = Math.round(
            parseInt(accent.slice(i, i + 2), 16) * keep +
              parseInt(plate.slice(i, i + 2), 16) * (1 - keep),
          );
          return value.toString(16).padStart(2, '0');
        })
        .join('');
    const accents = [
      '',
      "[data-accent='azur']",
      "[data-accent='indigo']",
      "[data-accent='violet']",
      "[data-accent='orchidee']",
      "[data-accent='cyan']",
    ];
    for (const theme of ['dark', 'light'] as const) {
      const themeRoot = theme === 'dark' ? "[data-theme='dark']" : "[data-theme='light']";
      const themePlate = token(block(themeRoot), '--bg-surface-1')!;
      for (const accent of accents) {
        const selector =
          accent === '' ? themeRoot : theme === 'dark' ? accent : `${themeRoot}${accent}`;
        // The light field is tinted per accent: its own block overrides the plate.
        const plate = token(block(selector), '--bg-surface-1') ?? themePlate;
        const value = token(block(selector), '--accent');
        // A light accent without its own block inherits the platinum of the theme.
        const hex = value ?? token(block(themeRoot), '--accent')!;
        for (let index = 0; index < ACCENT_STEPS.length; index += 1) {
          const shade = accentShade(index);
          const kept = /(\d+)%/.exec(shade)?.[1];
          const shown = kept === undefined ? hex : mix(hex, plate, Number(kept) / 100);
          expect(contrastRatio(shown.toUpperCase(), plate.toUpperCase())).toBeGreaterThan(3);
        }
      }
    }
  });

  it('draws the instruments in the same steps and keeps the unsplit line neutral', () => {
    const colors = seriesColors([
      instrument('i0'),
      instrument('i1'),
      { ...instrument('UNSPLIT'), kind: 'UNSPLIT' as const },
      instrument('i2'),
    ]);

    expect(colors.get('i0')).toBe('var(--accent)');
    expect(colors.get('i1')).toBe(accentShade(1));
    expect(colors.get('i2')).toBe(accentShade(2));
    expect(colors.get('UNSPLIT')).toBe('var(--chart-allocation-2)');
  });
});
