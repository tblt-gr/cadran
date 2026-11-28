import { unwrap, problemError } from '@/lib/apiRequest';
import { readPortfolioOperation, type PortfolioOperation } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';

/** One operation by id; `initial` shows the already-listed row while the read refreshes it. */
export function useOperation(id: string | null, initial?: PortfolioOperation) {
  return useQuery({
    queryKey: ['portfolio-operation', id],
    enabled: id !== null,
    initialData: initial,
    queryFn: async ({ signal }) => {
      const result = await readPortfolioOperation({
        path: { id: id! },
        signal,
      });
      return unwrap(result, problemError);
    },
  });
}
