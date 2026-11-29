import { unwrap } from '@/lib/apiRequest';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { listAccountGroups, type AccountGroup } from '@cadran/api-client';
import { groupRequestError } from '@/features/accounts/groups/groupError';

const PAGE_SIZE = 100;

/** Every page of the workspace groups; throws when any page cannot be read. */
export async function listAllAccountGroups(
  includeArchived: boolean,
  signal?: AbortSignal,
  parentEligible = false,
): Promise<AccountGroup[]> {
  return fetchAllPages(
    async (page) =>
      unwrap(
        await listAccountGroups({
          query: {
            includeArchived,
            page,
            pageSize: PAGE_SIZE,
            ...(parentEligible ? { parentEligible } : {}),
          },
          ...(signal ? { signal } : {}),
        }),
        groupRequestError,
      ),
    { maxPages: 10 },
  );
}
