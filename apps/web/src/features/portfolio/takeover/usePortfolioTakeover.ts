import { unwrap, problemError } from '@/lib/apiRequest';
import { readPortfolioTakeover } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';

/** Whether the account can still take over its positions, and the takeover once done. */
export function usePortfolioTakeover(accountId: string, enabled = true) {
  return useQuery({
    queryKey: ['portfolio-takeover', accountId],
    enabled,
    queryFn: async () => {
      const result = await readPortfolioTakeover({ path: { accountId } });
      return unwrap(result, problemError);
    },
  });
}
