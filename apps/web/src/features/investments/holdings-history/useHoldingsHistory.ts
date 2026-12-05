import { unwrap } from '@/lib/apiRequest';
import { readHoldingsHistory } from '@cadran/api-client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { operationRequestError } from '@/features/portfolio/portfolio-account/operations/operationError';

export type HistoryMode = 'ACCOUNT' | 'INSTRUMENT';

/** One read of the value over time. The key stays under `holdings`, which every portfolio write invalidates. */
export function useHoldingsHistory(by: HistoryMode, from: string | undefined, to: string) {
  return useQuery({
    queryKey: ['holdings', 'history', by, from ?? null, to],
    // A new period keeps the previous lines on screen while it loads.
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const result = await readHoldingsHistory({
        query: from === undefined ? { by, to } : { by, from, to },
        signal,
      });
      return unwrap(result, operationRequestError);
    },
  });
}
