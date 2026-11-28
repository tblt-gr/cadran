import { unwrap } from '@/lib/apiRequest';
import {
  readMonthlyRecap,
  readMonthlyRecapPreferences,
  saveMonthlyRecapPreferences,
  type MonthlyRecapPreferencesInput,
} from '@cadran/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { budgetRequestError } from '@/features/budget/budgetError';
import { useIncludeUpcoming } from '@/features/settings/interface/useIncludeUpcoming';

const RECAP_PREFERENCES_QUERY_KEY = ['monthly-recap-preferences'];

export function useMonthlyRecap(month: string, includeUpcomingOverride?: boolean, enabled = true) {
  const upcoming = useIncludeUpcoming();
  const includeUpcoming = includeUpcomingOverride ?? upcoming.includeUpcoming;

  return useQuery({
    enabled: enabled && upcoming.ready,
    queryKey: ['monthly-recap', month, includeUpcoming],
    queryFn: async ({ signal }) => {
      const result = await readMonthlyRecap({
        query: { month, includeUpcoming },
        signal,
      });
      return unwrap(result, budgetRequestError);
    },
  });
}

export function useRecapPreferences() {
  return useQuery({
    queryKey: RECAP_PREFERENCES_QUERY_KEY,
    queryFn: async ({ signal }) => {
      const result = await readMonthlyRecapPreferences({ signal });
      return unwrap(result, budgetRequestError);
    },
  });
}

/**
 * Persists the recap visibility selection. A stale version is refused with a
 * 409 by the backend; the caller never retries blindly with the same version,
 * it invalidates the cached preferences so the workspace's current selection
 * and version come back before another save is attempted.
 */
export function useSaveRecapPreferences() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: MonthlyRecapPreferencesInput) => {
      const result = await withCsrfRetry(() => saveMonthlyRecapPreferences({ body: input }));
      return unwrap(result, budgetRequestError);
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: RECAP_PREFERENCES_QUERY_KEY });
    },
    onSuccess: (data) => {
      queryClient.setQueryData(RECAP_PREFERENCES_QUERY_KEY, data);
    },
  });
}
