import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect } from 'react';
import {
  INTERFACE_PREFERENCES_SAVE_KEY,
  interfacePreferencesQueryOptions,
  useInterfacePreferences,
  useUpdateInterfacePreferences,
} from '@/features/settings/interface/useInterfacePreferences';
import {
  applyStoredAmountsHidden,
  areAmountsHidden,
  chooseAmountsHidden,
  setAmountsHidden,
} from '@/lib/amountPrivacy';

/** Applies the stored choice to the screen as soon as it is read, before anything is painted. */
export function useStoredAmountPrivacy(): void {
  const value = useInterfacePreferences().data?.amountsHidden;
  const saving = useIsMutating({ mutationKey: INTERFACE_PREFERENCES_SAVE_KEY }) > 0;

  useLayoutEffect(() => {
    if (value !== undefined) applyStoredAmountsHidden(value, saving);
  }, [value, saving]);
}

/**
 * The one way to change "hide amounts": the screen follows at once, then the choice is saved with
 * the workspace. A mask that cannot be saved stays; a reveal that cannot be saved is undone.
 */
export function useChangeAmountsHidden() {
  const queryClient = useQueryClient();
  const update = useUpdateInterfacePreferences();

  return async (next: boolean): Promise<void> => {
    chooseAmountsHidden(next);
    try {
      await update.mutateAsync({ amountsHidden: next });
    } catch (error) {
      if (!next && !areAmountsHidden()) {
        const { queryKey } = interfacePreferencesQueryOptions;
        setAmountsHidden(queryClient.getQueryData(queryKey)?.amountsHidden ?? true);
      }
      throw error;
    }
  };
}
