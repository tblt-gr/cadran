import { useQuery } from '@tanstack/react-query';
import { readReportFlows, type PeriodFlow } from '@cadran/api-client';
import { problemError, unwrap } from '@/lib/apiRequest';
import type { FlowMode } from './useFlowMode';

export interface FlowPeriod {
  /** First month, `YYYY-MM`. */
  from: string;
  to: string;
}

/** January of the first year to December of the last. */
export function yearPeriod(first: number, last: number): FlowPeriod {
  return { from: `${first}-01`, to: `${last}-12` };
}

/**
 * The money flow of a period. Switching the mode keeps the previous diagram until the new one
 * arrives; another period never shows the figures of the former one.
 */
export function usePeriodFlow(period: FlowPeriod | null, mode: FlowMode, enabled: boolean) {
  const from = period?.from ?? null;
  const to = period?.to ?? null;

  return useQuery<PeriodFlow>({
    enabled: enabled && period !== null,
    queryKey: ['period-flow', from, to, mode],
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === from && previousQuery?.queryKey[2] === to
        ? previous
        : undefined,
    queryFn: async ({ signal }) => {
      // The running month stays in the total and out of the average: it is not a typical month.
      const result = await readReportFlows({
        query: { from: from!, to: to!, mode, incompleteMonths: 'exclude' },
        signal,
      });
      return unwrap(result, problemError);
    },
  });
}
