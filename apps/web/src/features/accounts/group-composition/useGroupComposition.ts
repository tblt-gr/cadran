import { unwrap } from '@/lib/apiRequest';
import { readAccountGroupComposition } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { accountRequestError } from '@/features/accounts/accountError';

/** Server-calculated split of one parent group at the overview's valuation date. */
export function useGroupComposition(groupId: string, asOf: string) {
  return useQuery({
    queryKey: ['account-groups', groupId, 'composition', asOf],
    queryFn: async ({ signal }) => {
      const result = await readAccountGroupComposition({
        path: { id: groupId },
        query: { asOf },
        signal,
      });
      return unwrap(result, accountRequestError);
    },
  });
}
