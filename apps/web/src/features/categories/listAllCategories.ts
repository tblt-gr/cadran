import { unwrap } from '@/lib/apiRequest';
import { listCategories, type Category } from '@cadran/api-client';
import { fetchAllPages, PartialList } from '@/lib/fetchAllPages';
import { categoryRequestError } from './categoryError';

const PAGE_SIZE = 100;
const MAX_PAGES = 5;

/** The workspace holds more categories than the tree can load: a partial tree would mislead. */
export class PartialCategoryList extends PartialList {}

/** The tree needs every category of the workspace: it is bounded to 500, so at most 5 pages. */
export async function listAllCategories(
  includeArchived: boolean,
  signal: AbortSignal,
): Promise<Category[]> {
  try {
    return await fetchAllPages(
      async (page) =>
        unwrap(
          await listCategories({
            query: { includeArchived, page, pageSize: PAGE_SIZE },
            signal,
          }),
          categoryRequestError,
        ),
      { maxPages: MAX_PAGES },
    );
  } catch (error) {
    if (error instanceof PartialList) throw new PartialCategoryList();
    throw error;
  }
}
