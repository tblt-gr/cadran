import { groupDotColour, paintGroups } from '@/features/account-groups/group-color';
import { shadeSeries } from '@/lib/shadeSeries';
import type { AccountGroupComposition, NetWorthAmount, NetWorthShare } from '@cadran/api-client';

/** One slice and table row, whichever view it comes from. */
export interface CompositionEntry {
  color: string | null;
  institution: string | null;
  key: string;
  label: string;
  share: NetWorthShare;
  value: NetWorthAmount | null;
}

export type CompositionView = 'subgroup' | 'account';

export function subgroupEntries(
  composition: AccountGroupComposition,
  directLabel: string,
  chosen: ReadonlyMap<string, string>,
): CompositionEntry[] {
  const painted = paintGroups(
    composition.bySubgroup.map((entry) => ({ color: entry.color, groupId: entry.id })),
    chosen,
  );
  return composition.bySubgroup.map((entry, index) => ({
    color: painted[index]?.color ?? null,
    institution: null,
    key: `${entry.kind}:${entry.id}`,
    label: entry.kind === 'DIRECT' ? directLabel : entry.label,
    share: entry.share,
    value: entry.value,
  }));
}

/** Each account takes its own shade of the group colour, so the slices read as several accounts. */
export function accountEntries(
  composition: AccountGroupComposition,
  chosen: ReadonlyMap<string, string>,
): CompositionEntry[] {
  const shades = shadeSeries(
    groupDotColour(composition.groupId, chosen),
    composition.byAccount.length,
  );
  return composition.byAccount.map((entry, index) => ({
    color: shades[index] ?? entry.color,
    institution: entry.institution,
    key: entry.id,
    label: entry.label,
    share: entry.share,
    value: entry.value,
  }));
}
