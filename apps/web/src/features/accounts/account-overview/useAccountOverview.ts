import { unwrap } from '@/lib/apiRequest';
import { readAccountOverview } from '@cadran/api-client';
import type { GroupingMode } from '@/features/account-groups/grouping-mode/groupingMode';
import { useQuery } from '@tanstack/react-query';
import { accountRequestError } from '@/features/accounts/accountError';

/** Section headings with server-calculated totals; the rows are read per section. */
export function useAccountOverview(
  grouping: GroupingMode,
  includeClosed: boolean,
  includeArchived: boolean,
) {
  return useQuery({
    queryKey: ['accounts', 'overview', grouping, includeClosed, includeArchived],
    queryFn: async ({ signal }) => {
      const result = await readAccountOverview({
        query: { grouping, includeArchived, includeClosed },
        signal,
      });
      return unwrap(result, accountRequestError);
    },
  });
}
