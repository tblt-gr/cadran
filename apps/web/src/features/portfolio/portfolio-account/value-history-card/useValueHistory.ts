import { unwrap } from '@/lib/apiRequest';
import { readPortfolioValuationHistory } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { operationRequestError } from '@/features/portfolio/portfolio-account/operations/operationError';

type History = NonNullable<Awaited<ReturnType<typeof readPortfolioValuationHistory>>['data']>;

export function useValueHistory(accountId: string, to: string, from: string | undefined) {
  return useQuery({
    queryKey: ['portfolio-valuation-history', accountId, from ?? null, to],
    // A new range keeps the previous curve of the same account on screen while it loads.
    placeholderData: (previous: History | undefined, previousQuery) =>
      previousQuery?.queryKey[1] === accountId ? previous : undefined,
    queryFn: async ({ signal }) => {
      const result = await readPortfolioValuationHistory({
        path: { accountId },
        query: from === undefined ? { to } : { from, to },
        signal,
      });
      return unwrap(result, operationRequestError);
    },
  });
}
