import { useQuery } from '@tanstack/react-query';
import { readMonthlyFlows } from '@cadran/api-client';
import { problemError, unwrap } from '@/lib/apiRequest';
import { useIncludeUpcoming } from '@/features/settings/interface/useIncludeUpcoming';
import type { BudgetAxis } from '@/features/budget/monthly-budget/budgetPeriod';

/** The month's money flow; `enabled` keeps it unrequested while its card is out of the viewport. */
export function useMonthlyFlow(month: string, axis: BudgetAxis | null, enabled: boolean) {
  const upcoming = useIncludeUpcoming();

  return useQuery({
    enabled: enabled && upcoming.ready,
    queryKey: ['monthly-flow', month, axis, upcoming.includeUpcoming],
    queryFn: async ({ signal }) => {
      const result = await readMonthlyFlows({
        query: {
          month,
          includeUpcoming: upcoming.includeUpcoming,
          ...(axis === null ? {} : { axis }),
        },
        signal,
      });
      return unwrap(result, problemError);
    },
  });
}
