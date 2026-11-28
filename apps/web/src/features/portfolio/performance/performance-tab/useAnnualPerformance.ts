import { unwrap, problemError } from '@/lib/apiRequest';
import { readPortfolioAnnualPerformance } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';

/** The twelve months, the year and the inception line of one account; every operation and valuation change invalidates it. */
export function useAnnualPerformance(accountId: string, year: number) {
  return useQuery({
    queryKey: ['portfolio-performance-annual', accountId, year],
    queryFn: async ({ signal }) => {
      const result = await readPortfolioAnnualPerformance({
        path: { accountId },
        query: { year: String(year) },
        signal,
      });
      return unwrap(result, problemError);
    },
  });
}
