import { unwrap } from '@/lib/apiRequest';
import { listPortfolioOperations, type PortfolioOperation } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { operationRequestError } from '@/features/portfolio/portfolio-account/operations/operationError';

const PAGE_SIZE = 100;
/** 10,000 operations a day. */
const MAX_PAGES = 100;

/** Reads the complete active set for a day, independently of table filters and pagination. */
export function useDayOperations(accountId: string, tradeDate: string) {
  return useQuery({
    queryKey: ['portfolio-operation-day', accountId, tradeDate],
    queryFn: async ({ signal }) => {
      const items: PortfolioOperation[] = [];
      for (let page = 1; page <= MAX_PAGES; page += 1) {
        const result = await listPortfolioOperations({
          path: { accountId },
          query: {
            from: tradeDate,
            to: tradeDate,
            page,
            pageSize: PAGE_SIZE,
            includeVoided: false,
          },
          signal,
        });
        const data = unwrap(result, operationRequestError);
        items.push(...data.items);
        if (items.length >= data.total) return activeInOrder(items);
        if (data.items.length === 0) break;
      }
      // Reordering a partial day would be wrong: fail instead of returning what was read.
      throw new Error('The operation day listing is incomplete.');
    },
  });
}

function activeInOrder(items: PortfolioOperation[]): PortfolioOperation[] {
  return items
    .filter((item) => item.state === 'ACTIVE')
    .sort((left, right) => left.sequence - right.sequence);
}
