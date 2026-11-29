import { unwrap } from '@/lib/apiRequest';
import { listAccounts, type Account, type AccountPage } from '@cadran/api-client';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { transactionRequestError } from './transactionError';

const PAGE_SIZE = 100;
const MAX_PAGES = 10;
/** The search for referenced accounts stops as soon as they are found, so it may go further. */
const MAX_REFERENCED_PAGES = 1_000;

async function listAccountPages(
  includeInactive: boolean,
  signal?: AbortSignal,
): Promise<Account[]> {
  return fetchAllPages(
    async (page) =>
      unwrap(
        await listAccounts({
          query: {
            includeArchived: includeInactive,
            includeClosed: includeInactive,
            page,
            pageSize: PAGE_SIZE,
          },
          signal,
        }),
        transactionRequestError,
      ),
    { maxPages: MAX_PAGES },
  );
}

/** Read every option so a primary account beyond the first page is still offered. */
export async function listActiveAccounts(signal?: AbortSignal): Promise<AccountPage> {
  const items = await listAccountPages(false, signal);

  return { items, total: items.length, page: 1, pageSize: items.length };
}

/** Every account of the workspace, archived and closed ones included, to name a filter chip. */
export function listAllAccounts(signal?: AbortSignal): Promise<Account[]> {
  return listAccountPages(true, signal);
}

export async function listReferencedAccounts(
  accountIds: readonly string[],
  signal?: AbortSignal,
): Promise<Account[]> {
  const unresolved = new Set(accountIds);
  const resolved: Account[] = [];

  for (let page = 1; unresolved.size > 0 && page <= MAX_REFERENCED_PAGES; page += 1) {
    const result = await listAccounts({
      query: { includeArchived: true, includeClosed: true, page, pageSize: PAGE_SIZE },
      signal,
    });
    const data = unwrap(result, transactionRequestError);

    for (const account of data.items) {
      if (unresolved.delete(account.id)) {
        resolved.push(account);
      }
    }

    if (page * PAGE_SIZE >= data.total) {
      break;
    }
  }

  return resolved;
}

export function mergeAccountOptions(primary: Account[], referenced: Account[]): Account[] {
  const merged = [...primary];
  const known = new Set(primary.map((account) => account.id));

  for (const account of referenced) {
    if (!known.has(account.id)) {
      merged.push(account);
    }
  }

  return merged;
}
