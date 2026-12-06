import { readFileSync } from 'node:fs';
import type { HoldingsHistorySeries } from '@cadran/api-client';
import { describe, expect, it } from 'vitest';
import { chosenGroupColors } from '@/features/account-groups/group-color';
import { contrastRatio } from '@/lib/shadeSeries';
import { accentShade, seriesColors } from './holdingsHistoryColors';

function account(key: string, groupId: string | null): HoldingsHistorySeries {
  return { key, kind: 'ACCOUNT', label: key, accountId: key, primaryGroupId: groupId, values: [] };
}
function instrument(key: string): HoldingsHistorySeries {
  return { key, kind: 'INSTRUMENT', label: key, accountId: null, primaryGroupId: null, values: [] };
}

describe('seriesColors', () => {
  const groups = new Map([
    ['g1', '#486DF0'],
    ['g2', '#E0A458'],
  ]);

  it('gives two accounts of one group two shades of its colour and another group its own colour', () => {
    const colors = seriesColors(
      [account('a', 'g1'), account('b', 'g1'), account('c', 'g2')],
      groups,
    );

    expect(colors.get('a')).not.toBe(colors.get('b'));
    // Same hue: the blue channel leads in both shades of the blue group.
    for (const key of ['a', 'b']) {
      const hex = colors.get(key)!;
      expect(parseInt(hex.slice(5, 7), 16)).toBeGreaterThan(parseInt(hex.slice(1, 3), 16));
    }
    expect(colors.get('c')).toBe('#E0A458');
  });

  it('keeps the shades of a dark group colour readable on the plate of each theme', () => {
    for (const theme of ['dark', 'light'] as const) {
      const colors = seriesColors(
        [account('a', 'g3'), account('b', 'g3'), account('c', 'g3')],
        new Map([['g3', '#2B2B6B']]),
        theme,
      );
      for (const hex of colors.values()) {
        expect(contrastRatio(hex, theme === 'dark' ? '#111113' : '#FFFFFF')).toBeGreaterThan(3);
      }
    }
  });

  it('draws a single ungrouped account, or one of an unknown group, in the accent', () => {
    expect(seriesColors([account('a', null)], groups).get('a')).toBe('var(--accent)');
    expect(seriesColors([account('b', 'gone')], groups).get('b')).toBe('var(--accent)');
  });

  it('softens several ungrouped accounts from the accent, never to another hue', () => {
    const colors = seriesColors(
      [account('a', null), account('b', null), account('c', null)],
      groups,
    );

    expect(colors.get('a')).toBe('var(--accent)');
    for (const key of ['b', 'c']) {
      expect(colors.get(key)).toMatch(
        /^color-mix\(in srgb, var\(--accent\) \d+%, var\(--bg-surface-1\)\)$/,
      );
    }
    expect(colors.get('b')).not.toBe(colors.get('c'));
  });

  it('keeps every ungrouped shade at 3:1 on the plate for each theme and accent', () => {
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
        for (const count of [2, 3, 5, 8]) {
          for (let index = 0; index < count; index += 1) {
            const shade = accentShade(index, count);
            const kept = /(\d+)%/.exec(shade)?.[1];
            const shown = kept === undefined ? hex : mix(hex, plate, Number(kept) / 100);
            expect(contrastRatio(shown.toUpperCase(), plate.toUpperCase())).toBeGreaterThan(3);
          }
        }
      }
    }
  });

  it('keeps a group colour only when the owner chose it, directly or through a parent', () => {
    const group = (colorMode: 'AUTO' | 'PARENT' | 'CUSTOM', parentId: string | null) => ({
      colorMode,
      parentId,
      resolvedColor: '#112233',
    });
    const chosen = chosenGroupColors(
      new Map([
        ['auto', group('AUTO', null)],
        ['custom', group('CUSTOM', null)],
        ['child', group('PARENT', 'custom')],
        ['shaded', group('AUTO', 'custom')],
        ['plain', group('AUTO', 'auto')],
      ]),
    );

    expect([...chosen.keys()].sort()).toEqual(['child', 'custom', 'shaded']);
  });

  it('starts with the accent then cycles the eight series tokens and keeps the unsplit line neutral', () => {
    const lines = Array.from({ length: 10 }, (_, index) => instrument(`i${index}`));
    const colors = seriesColors(
      [...lines, { ...instrument('UNSPLIT'), kind: 'UNSPLIT' as const }],
      groups,
    );

    expect(colors.get('i0')).toBe('var(--accent)');
    expect(colors.get('i1')).toBe('var(--chart-series-1)');
    expect(colors.get('i8')).toBe('var(--chart-series-8)');
    expect(colors.get('i9')).toBe('var(--chart-series-1)');
    expect(colors.get('UNSPLIT')).toBe('var(--chart-allocation-2)');
  });
});
