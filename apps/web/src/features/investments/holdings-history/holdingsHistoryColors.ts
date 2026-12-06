import { ACCENT_COLOUR, seriesColour, softerShade } from '@/lib/default-colours';
import { shadeLines } from '@/lib/shadeSeries';
import type { HoldingsHistorySeries } from '@cadran/api-client';

/** The accent of the interface, then softer mixes of it: one hue, never another. */
export function accentShade(index: number, count: number): string {
  return softerShade(ACCENT_COLOUR, index, count);
}

/** The neutral of the accounts valued in total, which have no line of their own. */
const UNSPLIT = 'var(--chart-allocation-2)';

/**
 * One colour per series, by key. An account takes the colour of its primary group, and the accounts
 * of one group each take a distinct shade of it; an ungrouped account takes the accent of the interface, several of them softer mixes of it. An instrument
 * takes the accent first, then the next hue of the series and the accounts valued in total a neutral.
 */
export function seriesColors(
  series: readonly HoldingsHistorySeries[],
  /** Only the groups that carry a colour of their own (a chosen one, or inherited from one). */
  groupColors: ReadonlyMap<string, string>,
  theme: 'dark' | 'light' = 'dark',
  plate: string | null = null,
): Map<string, string> {
  const colors = new Map<string, string>();
  const inGroup = new Map<string, HoldingsHistorySeries[]>();
  const ungrouped: HoldingsHistorySeries[] = [];
  let hue = 0;
  for (const line of series) {
    if (line.kind === 'INSTRUMENT') {
      colors.set(line.key, seriesColour(hue));
      hue += 1;
    } else if (line.kind === 'UNSPLIT') {
      colors.set(line.key, UNSPLIT);
    } else if (line.primaryGroupId !== null && groupColors.has(line.primaryGroupId)) {
      inGroup.set(line.primaryGroupId, [...(inGroup.get(line.primaryGroupId) ?? []), line]);
    } else {
      ungrouped.push(line);
    }
  }
  ungrouped.forEach((line, index) => colors.set(line.key, accentShade(index, ungrouped.length)));
  for (const [groupId, members] of inGroup) {
    const shades = shadeLines(groupColors.get(groupId), members.length, theme, plate);
    members.forEach((member, index) => colors.set(member.key, shades[index] ?? 'var(--accent)'));
  }
  return colors;
}
