import { listAccounts, type Account, type AccountGroup } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { listAllAccountGroups } from '@/features/account-groups/listAllAccountGroups';
import { goalRequestError } from '@/features/goals/goalError';
import { unwrap } from '@/lib/apiRequest';
import { fetchAllPages } from '@/lib/fetchAllPages';

export interface FundAccounts {
  accounts: Account[];
  groups: AccountGroup[];
}

/** The non-archived accounts, closed ones included, with the groups that gather them. */
export function useFundAccounts() {
  const accounts = useQuery({
    queryKey: ['accounts', 'emergency-fund'],
    queryFn: ({ signal }) =>
      fetchAllPages(
        async (page) =>
          unwrap(
            await listAccounts({
              query: { includeArchived: false, includeClosed: true, page, pageSize: 100 },
              signal,
            }),
            goalRequestError,
          ),
        { maxPages: 10 },
      ),
  });
  const groups = useQuery({
    queryKey: ['account-groups', 'emergency-fund'],
    queryFn: ({ signal }) => listAllAccountGroups(false, signal),
  });
  const data: FundAccounts | null =
    accounts.data && groups.data ? { accounts: accounts.data, groups: groups.data } : null;

  return { data, isPending: accounts.isPending || groups.isPending };
}
