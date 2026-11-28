import { unwrap } from '@/lib/apiRequest';
import {
  readPortfolioSummary,
  readPortfolioAllocation,
  type PortfolioOverviewAllocation,
} from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { operationRequestError } from './portfolio-account/operations/operationError';
export type AllocationBy = PortfolioOverviewAllocation['by'];
export function usePortfolioSummary(accountId: string, asOf: string, enabled = true) {
  return useQuery({
    queryKey: ['portfolio-summary', accountId, asOf],
    enabled,
    queryFn: async ({ signal }) => {
      const result = await readPortfolioSummary({
        path: { accountId },
        query: { asOf },
        signal,
      });
      return unwrap(result, operationRequestError);
    },
  });
}
export function usePortfolioAllocation(
  accountId: string,
  asOf: string,
  by: AllocationBy,
  enabled = true,
) {
  return useQuery({
    queryKey: ['portfolio-allocation', accountId, asOf, by],
    enabled,
    queryFn: async ({ signal }) => {
      const result = await readPortfolioAllocation({
        path: { accountId },
        query: { asOf, by },
        signal,
      });
      return unwrap(result, operationRequestError);
    },
  });
}
