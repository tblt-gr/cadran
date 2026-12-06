import type { AccountGroup } from '@cadran/api-client';
import { ACCENT_COLOUR, seriesColour } from '@/lib/default-colours';
export { canonicalSvgColor as canonicalGroupColor, svgColor as groupColor } from '@/lib/svg-color';

/** Preview only; the server assigns each new group's authoritative default. */
export const NEW_GROUP_COLOR = '#486DF0';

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

/**
 * Entries of a chart or a legend painted for display: a group with a chosen colour keeps it, any
 * other takes the default of its slot (the accent first, then the series hues), one slot per group
 * in order of appearance so that every slice stays distinct. An entry without a group stays as it is.
 */
export function paintGroups<T extends { color: string | null; groupId: string | null }>(
  entries: readonly T[],
  chosen: ReadonlyMap<string, string>,
): T[] {
  const slots = new Map<string, number>();
  return entries.map((entry) => {
    if (entry.groupId === null) return entry;
    const own = chosen.get(entry.groupId);
    if (own !== undefined) return { ...entry, color: own };
    if (!slots.has(entry.groupId)) slots.set(entry.groupId, slots.size);
    return { ...entry, color: seriesColour(slots.get(entry.groupId)!) };
  });
}

/** One group on its own (a dot, a heading): its chosen colour, else the accent. */
export function groupDotColour(
  groupId: string | null | undefined,
  chosen: ReadonlyMap<string, string>,
): string {
  return (groupId == null ? undefined : chosen.get(groupId)) ?? ACCENT_COLOUR;
}
