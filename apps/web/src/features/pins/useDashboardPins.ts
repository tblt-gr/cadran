import { useIsMutating } from '@tanstack/react-query';
import { useSession } from '@/features/auth/useSession';
import {
  INTERFACE_PREFERENCES_SAVE_KEY,
  useInterfacePreferences,
  useUpdateInterfacePreferences,
} from '@/features/settings/interface/useInterfacePreferences';
import type { DashboardPin } from './dashboardPins';

/**
 * The pinned dashboard cards of the workspace and the one way to change them. Writes go through
 * the interface preferences helper; `busy` holds all the toggles while a save is in flight.
 */
export function useDashboardPins() {
  const preferences = useInterfacePreferences();
  const save = useUpdateInterfacePreferences();
  const session = useSession();
  const busy = useIsMutating({ mutationKey: INTERFACE_PREFERENCES_SAVE_KEY }) > 0;

  return {
    pins: preferences.data?.dashboardPins,
    owner: session.data?.workspace?.role === 'OWNER',
    busy,
    saveError: save.isError,
    write(next: readonly DashboardPin[]) {
      if (preferences.data === undefined) return;
      save.mutate({ dashboardPins: [...next] });
    },
  };
}
