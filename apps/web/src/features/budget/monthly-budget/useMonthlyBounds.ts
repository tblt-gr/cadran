import { unwrap, problemError } from '@/lib/apiRequest';
import { readMonthlyBounds } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';

const MONTHLY_BOUNDS_KEY = 'monthly-bounds';

/** First month with eligible workspace data and the workspace's current month. */
export function useMonthlyBounds() {
  return useQuery({
    queryKey: [MONTHLY_BOUNDS_KEY],
    queryFn: async ({ signal }) => {
      const result = await readMonthlyBounds({ signal });
      return unwrap(result, problemError);
    },
  });
}
