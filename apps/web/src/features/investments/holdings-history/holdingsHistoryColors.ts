import { shadeSeries } from '@/lib/shadeSeries';
import type { HoldingsHistorySeries } from '@cadran/api-client';

/** The palette of the instrument lines: `--chart-series-1` to `--chart-series-8`, cycled after eight. */
const SERIES_PALETTE_SIZE = 8;

/** The platinum of the curves, for an account that belongs to no group. */
const UNGROUPED = 'var(--chart-allocation-1)';
/** The neutral of the accounts valued in total, which have no line of their own. */
const UNSPLIT = 'var(--chart-allocation-2)';

export function paletteColor(index: number): string {
  return `var(--chart-series-${(index % SERIES_PALETTE_SIZE) + 1})`;
}

/**
 * One colour per series, by key. An account takes the colour of its primary group, and the accounts
 * of one group each take a distinct shade of it; an ungrouped account is platinum. An instrument
 * takes the next hue of the palette and the accounts valued in total a neutral.
 */
export function seriesColors(
  series: readonly HoldingsHistorySeries[],
  groupColors: ReadonlyMap<string, string>,
): Map<string, string> {
  const colors = new Map<string, string>();
  const inGroup = new Map<string, HoldingsHistorySeries[]>();
  let hue = 0;
  for (const line of series) {
    if (line.kind === 'INSTRUMENT') {
      colors.set(line.key, paletteColor(hue));
      hue += 1;
    } else if (line.kind === 'UNSPLIT') {
      colors.set(line.key, UNSPLIT);
    } else if (line.primaryGroupId !== null && groupColors.has(line.primaryGroupId)) {
      inGroup.set(line.primaryGroupId, [...(inGroup.get(line.primaryGroupId) ?? []), line]);
    } else {
      colors.set(line.key, UNGROUPED);
    }
  }
  for (const [groupId, members] of inGroup) {
    const shades = shadeSeries(groupColors.get(groupId), members.length);
    members.forEach((member, index) => colors.set(member.key, shades[index] ?? UNGROUPED));
  }
  return colors;
}
