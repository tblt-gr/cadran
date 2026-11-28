import { unwrap } from '@/lib/apiRequest';
import {
  closePeriod,
  readPeriodStatus,
  reopenPeriod,
  type ClosePeriodRequest,
  type PeriodStatus,
} from '@cadran/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { periodClosureRequestError } from './periodClosureError';

const statusKey = (period: string) => ['period-status', period] as const;

/** The month's server-computed state and the two writes that change it. */
export function usePeriodClosure(period: string, onDone: () => void) {
  const queryClient = useQueryClient();

  const status = useQuery<PeriodStatus>({
    queryKey: statusKey(period),
    queryFn: async ({ signal }) => {
      const result = await readPeriodStatus({ path: { period }, signal });
      return unwrap(result, periodClosureRequestError);
    },
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: statusKey(period) });
    await queryClient.invalidateQueries({ queryKey: ['period-closures'] });
    // A closed month freezes the figures its goals are evaluated on.
    await queryClient.invalidateQueries({ queryKey: ['goal-evaluations'] });
  }

  const close = useMutation({
    mutationFn: async (body: ClosePeriodRequest) => {
      const result = await withCsrfRetry(() => closePeriod({ path: { period }, body }));
      return unwrap(result, periodClosureRequestError);
    },
    onError: refresh,
    onSuccess: async () => {
      await refresh();
      onDone();
    },
  });

  const reopen = useMutation({
    mutationFn: async (body: { reason: string; version: number }) => {
      const result = await withCsrfRetry(() => reopenPeriod({ path: { period }, body }));
      return unwrap(result, periodClosureRequestError);
    },
    onError: refresh,
    onSuccess: async () => {
      await refresh();
      onDone();
    },
  });

  return { close, reopen, status };
}
