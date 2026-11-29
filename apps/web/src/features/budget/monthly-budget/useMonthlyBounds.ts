import { unwrap, problemError } from '@/lib/apiRequest';
import { readMonthlyBounds } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';

/** First month with eligible workspace data and the workspace's current month. */
export function useMonthlyBounds() {
  return useQuery({
    queryKey: ['monthly-bounds'],
    queryFn: async ({ signal }) => {
      const result = await readMonthlyBounds({ signal });
      return unwrap(result, problemError);
    },
  });
}
