import {
  useShownInterfacePreferences,
  useUpdateInterfacePreferences,
} from '@/features/settings/interface/useInterfacePreferences';

/** Whether the transfers also list the accounts without movement, stored with the workspace. */
export function useShowEmptyTransferAccounts() {
  const preferences = useShownInterfacePreferences();
  const update = useUpdateInterfacePreferences();

  return {
    shown: preferences?.showEmptyTransferAccounts ?? false,
    ready: preferences !== undefined,
    error: update.error,
    change: (showEmptyTransferAccounts: boolean) => update.mutate({ showEmptyTransferAccounts }),
  };
}
