import { unwrap } from '@/lib/apiRequest';
import { listPortfolioOperations, type PortfolioOperation } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { fetchAllPages } from '@/lib/fetchAllPages';
import { operationRequestError } from '@/features/portfolio/portfolio-account/operations/operationError';

const PAGE_SIZE = 100;
/** 10,000 operations a day. */
const MAX_PAGES = 100;

/** Reads the complete active set for a day, independently of table filters and pagination. */
export function useDayOperations(accountId: string, tradeDate: string) {
  return useQuery({
    queryKey: ['portfolio-operation-day', accountId, tradeDate],
    // Reordering a partial day would be wrong: `fetchAllPages` fails instead of returning it.
    queryFn: async ({ signal }) =>
      activeInOrder(
        await fetchAllPages(
          async (page) =>
            unwrap(
              await listPortfolioOperations({
                path: { accountId },
                query: {
                  from: tradeDate,
                  to: tradeDate,
                  page,
                  pageSize: PAGE_SIZE,
                  includeVoided: false,
                },
                signal,
              }),
              operationRequestError,
            ),
          { maxPages: MAX_PAGES },
        ),
      ),
  });
}

function activeInOrder(items: PortfolioOperation[]): PortfolioOperation[] {
  return items
    .filter((item) => item.state === 'ACTIVE')
    .sort((left, right) => left.sequence - right.sequence);
}
