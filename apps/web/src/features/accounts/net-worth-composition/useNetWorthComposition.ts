import { unwrap } from '@/lib/apiRequest';
import { readAccountOverviewComposition } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { accountRequestError } from '@/features/accounts/accountError';

/**
 * Server-calculated split of the whole net worth by account, read at the overview's valuation
 * date. The key starts with `accounts`, so every write that refreshes the overview refreshes it.
 */
export function useNetWorthComposition(asOf: string) {
  return useQuery({
    queryKey: ['accounts', 'overview', 'composition', asOf],
    queryFn: async ({ signal }) => {
      const result = await readAccountOverviewComposition({
        query: { asOf },
        signal,
      });
      return unwrap(result, accountRequestError);
    },
  });
}
