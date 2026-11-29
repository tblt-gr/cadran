import { unwrap } from '@/lib/apiRequest';
import { listAccounts, type Account } from '@cadran/api-client';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { categorizationRuleRequestError } from './categorizationRuleError';

const PAGE_SIZE = 100;

export async function listRuleScopeAccounts(signal?: AbortSignal): Promise<Account[]> {
  return fetchAllPages(
    async (page) =>
      unwrap(
        await listAccounts({
          query: { includeArchived: false, includeClosed: false, page, pageSize: PAGE_SIZE },
          signal,
        }),
        categorizationRuleRequestError,
      ),
    { maxPages: 10 },
  );
}
