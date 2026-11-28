import { unwrap } from '@/lib/apiRequest';
import { readMultiYearReport } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { annualRequestError } from '@/features/reports/annual/useAnnualReport';

export { AnnualRequestError as MultiYearRequestError } from '@/features/reports/annual/useAnnualReport';

/**
 * `from`/`to` omitted let the backend apply its own defaults (the workspace's
 * first data year to the current year), which is how the page learns the
 * true range bounds before the caller narrows them.
 */
export function useMultiYearReport(from?: number, to?: number, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ['multi-year-report', from ?? null, to ?? null],
    queryFn: async ({ signal }) => {
      // The running month stays in totals but cannot set a misleading minimum or median.
      const query: { from?: number; to?: number; incompleteMonths: 'exclude' } = {
        incompleteMonths: 'exclude',
      };
      if (from !== undefined) query.from = from;
      if (to !== undefined) query.to = to;
      const result = await readMultiYearReport({ query, signal });
      return unwrap(result, annualRequestError);
    },
  });
}
