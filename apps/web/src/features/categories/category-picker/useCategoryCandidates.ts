import { unwrap, problemError } from '@/lib/apiRequest';
import { listCategories, type CategoryType } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';

export function useCategoryCandidates(
  type: CategoryType | undefined,
  parentEligible: boolean,
  search: string,
) {
  return useQuery({
    queryKey: ['category-candidates', type ?? 'ALL', parentEligible, search],
    queryFn: async ({ signal }) => {
      const result = await listCategories({
        query: { type, search: search || undefined, parentEligible, page: 1, pageSize: 50 },
        signal,
      });
      return unwrap(result, problemError);
    },
    placeholderData: (previous) => previous,
  });
}
