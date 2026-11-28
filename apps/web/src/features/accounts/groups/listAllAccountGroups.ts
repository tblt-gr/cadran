import { unwrap } from '@/lib/apiRequest';
import { listAccountGroups, type AccountGroup } from '@cadran/api-client';
import { groupRequestError } from '@/features/accounts/groups/groupError';

const PAGE_SIZE = 100;

/** Every page of the workspace groups; throws when any page cannot be read. */
export async function listAllAccountGroups(
  includeArchived: boolean,
  signal?: AbortSignal,
  parentEligible = false,
): Promise<AccountGroup[]> {
  const items: AccountGroup[] = [];
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page += 1) {
    const result = await listAccountGroups({
      query: {
        includeArchived,
        page,
        pageSize: PAGE_SIZE,
        ...(parentEligible ? { parentEligible } : {}),
      },
      ...(signal ? { signal } : {}),
    });
    const data = unwrap(result, groupRequestError);
    if (page === 1) {
      totalPages = Math.ceil(data.total / data.pageSize);
    }
    items.push(...data.items);
  }

  return items;
}
