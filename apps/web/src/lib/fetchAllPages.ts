/** Not every row could be read: showing the part would silently mislead. */
export class PartialList extends Error {
  constructor() {
    super('The list could not be read completely.');
  }
}

/**
 * Reads pages 1, 2, ... until `total` rows are collected. An empty page before that, or `maxPages`
 * requests without reaching it, throws `PartialList`: a list is complete or it is an error. The
 * callback throws its own request error for a refused response.
 */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<{ items: readonly T[]; total: number }>,
  { maxPages }: { maxPages: number },
): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const data = await fetchPage(page);
    items.push(...data.items);
    if (items.length >= data.total) return items;
    if (data.items.length === 0) break;
  }
  throw new PartialList();
}
