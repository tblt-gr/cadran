import { unwrap } from '@/lib/apiRequest';
import {
  readInterfacePreferences,
  saveInterfacePreferences,
  type InterfacePreferences,
  type InterfacePreferencesInput,
} from '@cadran/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { invalidateUpcomingReads } from '@/lib/queryInvalidation';
import { interfacePreferencesError } from './interfacePreferencesError';

const interfacePreferencesQueryKey = ['interface-preferences'] as const;
export const INTERFACE_PREFERENCES_SAVE_KEY = ['interface-preferences', 'save'] as const;

/** The workspace's interface preferences, identical on every device. */
export function useInterfacePreferences() {
  return useQuery<InterfacePreferences>({
    queryKey: interfacePreferencesQueryKey,
    queryFn: async ({ signal }) => {
      const result = await readInterfacePreferences({ signal });
      return unwrap(result, interfacePreferencesError);
    },
  });
}

/**
 * Saves with the stored version. A stale version (409) is never retried blindly: the cached
 * preferences are refetched so the workspace's current value and version come back first.
 */
export function useSaveInterfacePreferences() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: INTERFACE_PREFERENCES_SAVE_KEY,
    mutationFn: async (input: InterfacePreferencesInput) => {
      const result = await withCsrfRetry(() => saveInterfacePreferences({ body: input }));
      return unwrap(result, interfacePreferencesError);
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: interfacePreferencesQueryKey });
    },
    onSuccess: async (data) => {
      queryClient.setQueryData(interfacePreferencesQueryKey, data);
      await invalidateUpcomingReads(queryClient);
    },
  });
}
