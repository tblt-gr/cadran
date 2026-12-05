import {
  useShownInterfacePreferences,
  useUpdateInterfacePreferences,
} from '@/features/settings/interface/useInterfacePreferences';
import { columnsPatch, shownColumns } from './performanceColumnChoice';
import { useWorkspaceAccounts } from './useWorkspaceAccounts';

/** The columns one account's performance table shows, stored with the workspace. */
export function usePerformanceColumns(accountId: string) {
  const preferences = useShownInterfacePreferences();
  const update = useUpdateInterfacePreferences();
  const accounts = useWorkspaceAccounts();

  return {
    selected: shownColumns(preferences?.performanceColumns?.[accountId]),
    ready: preferences !== undefined,
    error: update.error,
    change: (next: readonly string[]) =>
      update.mutate(
        columnsPatch(
          accountId,
          next,
          accounts.data?.map((account) => account.id),
        ),
      ),
  };
}
