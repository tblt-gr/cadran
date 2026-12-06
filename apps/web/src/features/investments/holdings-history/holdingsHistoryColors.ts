import { shadeLines } from '@/lib/shadeSeries';
import type { AccountGroup, HoldingsHistorySeries } from '@cadran/api-client';

/** The palette of the instrument lines: `--chart-series-1` to `--chart-series-8`, cycled after eight. */
const SERIES_PALETTE_SIZE = 8;

/** How far the last of several ungrouped lines moves from the accent towards the plate, at most. */
const ACCENT_SPREAD = 0.3;

/** The accent of the interface, then lighter or softer mixes of it: one hue, never another. */
export function accentShade(index: number, count: number): string {
  if (index === 0 || count <= 1) return 'var(--accent)';
  const mixed = Math.round(
    Math.min(ACCENT_SPREAD, 0.1 * (count - 1)) * (index / (count - 1)) * 100,
  );
  return `color-mix(in srgb, var(--accent) ${100 - mixed}%, var(--bg-surface-1))`;
}
/** The neutral of the accounts valued in total, which have no line of their own. */
const UNSPLIT = 'var(--chart-allocation-2)';

export function paletteColor(index: number): string {
  return `var(--chart-series-${(index % SERIES_PALETTE_SIZE) + 1})`;
}

/**
 * One colour per series, by key. An account takes the colour of its primary group, and the accounts
 * of one group each take a distinct shade of it; an ungrouped account takes the accent of the interface, several of them softer mixes of it. An instrument
 * takes the next hue of the palette and the accounts valued in total a neutral.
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
      colors.set(line.key, paletteColor(hue));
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

/**
 * The groups whose colour was chosen by the owner: a custom colour, or the colour a sub-group takes
 * (as is or shaded) from such a parent. An automatic palette colour is a default of the group tree, not a choice, so it
 * does not tint the lines.
 */
export function chosenGroupColors(
  groups: ReadonlyMap<string, Pick<AccountGroup, 'colorMode' | 'parentId' | 'resolvedColor'>>,
): Map<string, string> {
  const chosen = (id: string, depth = 0): boolean => {
    const group = groups.get(id);
    if (group === undefined || depth > 8) return false;
    if (group.colorMode === 'CUSTOM') return true;
    return group.parentId !== null ? chosen(group.parentId, depth + 1) : false;
  };
  return new Map(
    [...groups].filter(([id]) => chosen(id)).map(([id, group]) => [id, group.resolvedColor]),
  );
}
