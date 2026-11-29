import { unwrap } from '@/lib/apiRequest';
import { listAccounts, type Account } from '@cadran/api-client';
import {
  CategorizationRuleRequestError,
  categorizationRuleRequestError,
} from './categorizationRuleError';

const PAGE_SIZE = 100;

export async function listRuleScopeAccounts(signal?: AbortSignal): Promise<Account[]> {
  const accounts: Account[] = [];
  let total = 0;

  for (let page = 1; page === 1 || accounts.length < total; page += 1) {
    const result = await listAccounts({
      query: { includeArchived: false, includeClosed: false, page, pageSize: PAGE_SIZE },
      signal,
    });
    const data = unwrap(result, categorizationRuleRequestError);

    total = data.total;
    accounts.push(...data.items);

    if (data.items.length === 0 && accounts.length < total) {
      throw new CategorizationRuleRequestError({});
    }
  }

  return accounts;
}
