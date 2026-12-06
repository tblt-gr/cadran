import { useMemo } from 'react';
import { chosenGroupColors } from '@/features/account-groups/group-color';
import { useAccountGroupIdentities } from './useAccountGroupIdentities';

const NONE: ReadonlyMap<string, string> = new Map();

/**
 * The groups whose colour the owner chose (custom or inherited from a custom parent), by id. Any
 * other group is drawn with the default of the interface, whatever colour the server resolved.
 */
export function useChosenGroupColours(): ReadonlyMap<string, string> {
  const groups = useAccountGroupIdentities();
  return useMemo(() => (groups.data ? chosenGroupColors(groups.data) : NONE), [groups.data]);
}
