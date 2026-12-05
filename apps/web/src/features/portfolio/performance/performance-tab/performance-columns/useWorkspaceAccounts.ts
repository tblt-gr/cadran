import { listAccounts, type Account } from '@cadran/api-client';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { operationRequestError } from '@/features/portfolio/portfolio-account/operations/operationError';
import { unwrap } from '@/lib/apiRequest';
import { fetchAllPages } from '@/lib/fetchAllPages';

/** Every account of the workspace, archived and closed ones included: they all still exist. */
export const workspaceAccountsQueryOptions = queryOptions<Account[]>({
  queryKey: ['accounts', 'every'],
  queryFn: ({ signal }) =>
    fetchAllPages(
      async (page) =>
        unwrap(
          await listAccounts({
            query: { includeArchived: true, includeClosed: true, page, pageSize: 100 },
            signal,
          }),
          operationRequestError,
        ),
      { maxPages: 10 },
    ),
});

export function useWorkspaceAccounts() {
  return useQuery(workspaceAccountsQueryOptions);
}
