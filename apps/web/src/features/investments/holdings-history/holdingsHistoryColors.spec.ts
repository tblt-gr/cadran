import type { HoldingsHistorySeries } from '@cadran/api-client';
import { describe, expect, it } from 'vitest';
import { paletteColor, seriesColors } from './holdingsHistoryColors';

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

  it('draws an ungrouped account, or one of an unknown group, in platinum', () => {
    const colors = seriesColors([account('a', null), account('b', 'gone')], groups);

    expect(colors.get('a')).toBe('var(--chart-allocation-1)');
    expect(colors.get('b')).toBe('var(--chart-allocation-1)');
  });

  it('cycles the eight series tokens after the eighth instrument and keeps the unsplit line neutral', () => {
    const lines = Array.from({ length: 10 }, (_, index) => instrument(`i${index}`));
    const colors = seriesColors(
      [...lines, { ...instrument('UNSPLIT'), kind: 'UNSPLIT' as const }],
      groups,
    );

    expect(colors.get('i0')).toBe('var(--chart-series-1)');
    expect(colors.get('i7')).toBe('var(--chart-series-8)');
    expect(colors.get('i8')).toBe(colors.get('i0'));
    expect(colors.get('i9')).toBe(paletteColor(1));
    expect(colors.get('UNSPLIT')).toBe('var(--chart-allocation-2)');
  });
});
