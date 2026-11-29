import { useQueryClient } from '@tanstack/react-query';
import { invalidateClassificationReads } from '@/lib/queryInvalidation';

/** A rule write can re-classify history: every view that shows a classification is refreshed. */
export function useRefreshCategorizationData() {
  const queryClient = useQueryClient();
  return () => invalidateClassificationReads(queryClient);
}
