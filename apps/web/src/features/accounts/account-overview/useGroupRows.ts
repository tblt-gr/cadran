import { unwrap } from '@/lib/apiRequest';
import { readAccountOverviewRows } from '@cadran/api-client';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { GroupingMode } from '@/features/account-groups/grouping-mode/groupingMode';
import { accountRequestError } from '@/features/accounts/accountError';

interface GroupRowsScope {
  asOf: string;
  enabled: boolean;
  groupKey: string;
  grouping: GroupingMode;
  includeArchived: boolean;
  includeClosed: boolean;
}

/**
 * Members of one table, fifty at a time. The cursor is bound to the group, the
 * grouping mode and the order version: a stale one answers 409 and the page offers a reload.
 */
export function useGroupRows({
  asOf,
  enabled,
  groupKey,
  grouping,
  includeArchived,
  includeClosed,
}: GroupRowsScope) {
  return useInfiniteQuery({
    enabled,
    queryKey: [
      'accounts',
      'overview-rows',
      groupKey,
      grouping,
      asOf,
      includeClosed,
      includeArchived,
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) => {
      const result = await readAccountOverviewRows({
        path: { groupKey },
        query: { asOf, cursor: pageParam, grouping, includeArchived, includeClosed },
        signal,
      });
      return unwrap(result, accountRequestError);
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}
