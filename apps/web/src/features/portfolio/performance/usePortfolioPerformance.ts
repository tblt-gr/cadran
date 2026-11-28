import { unwrap, problemError } from '@/lib/apiRequest';
import { readPortfolioPerformance } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';

export type PerformanceScope = 'MONTH' | 'YEAR' | 'INCEPTION';

/** Gain and returns of one account over a period; every operation and valuation change invalidates it. */
export function usePortfolioPerformance(
  accountId: string,
  scope: PerformanceScope,
  period: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: ['portfolio-performance', accountId, scope, period],
    enabled,
    queryFn: async ({ signal }) => {
      const result = await readPortfolioPerformance({
        path: { accountId },
        query: period === undefined ? { scope } : { scope, period },
        signal,
      });
      return unwrap(result, problemError);
    },
  });
}
