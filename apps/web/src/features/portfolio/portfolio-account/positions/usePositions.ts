import { unwrap } from '@/lib/apiRequest';
import { listPortfolioPositions } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { operationRequestError } from '@/features/portfolio/portfolio-account/operations/operationError';

export function usePositions(accountId: string, asOf: string, includeClosed: boolean) {
  return useQuery({
    queryKey: ['portfolio-positions', accountId, asOf, includeClosed],
    queryFn: async ({ signal }) => {
      const result = await listPortfolioPositions({
        path: { accountId },
        query: { asOf, includeClosed },
        signal,
      });
      return unwrap(result, operationRequestError);
    },
  });
}
