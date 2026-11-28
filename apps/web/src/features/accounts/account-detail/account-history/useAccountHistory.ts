import { unwrap } from '@/lib/apiRequest';
import { readAccountValuationHistory } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { accountRequestError } from '@/features/accounts/accountError';

type History = NonNullable<Awaited<ReturnType<typeof readAccountValuationHistory>>['data']>;

export function useAccountHistory(accountId: string, from: string | undefined, to: string) {
  return useQuery({
    queryKey: ['account-valuation-history', accountId, from ?? 'all', to],
    queryFn: async ({ signal }) => {
      const result = await readAccountValuationHistory({
        path: { id: accountId },
        query: from === undefined ? { to } : { from, to },
        signal,
      });
      return unwrap(result, accountRequestError);
    },
    // A new range keeps the previous curve of the same account on screen while it loads.
    placeholderData: (previous: History | undefined, previousQuery) =>
      previousQuery?.queryKey[1] === accountId ? previous : undefined,
  });
}
