import { unwrap, problemError } from '@/lib/apiRequest';
import {
  explainMonthlyKpi,
  readMonthlyProjection,
  type ExplainMonthlyKpiData,
  type MonthlyKpiExplanation,
} from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { useIncludeUpcoming } from '@/features/settings/interface/useIncludeUpcoming';

export function useMonthlyReport(month: string, enabled = true) {
  const upcoming = useIncludeUpcoming();

  return useQuery({
    enabled: enabled && upcoming.ready,
    queryKey: ['monthly-report', month, upcoming.includeUpcoming],
    queryFn: async ({ signal }) => {
      const result = await readMonthlyProjection({
        query: { month, includeUpcoming: upcoming.includeUpcoming },
        signal,
      });
      return unwrap(result, problemError);
    },
  });
}

type MonthlyKpi = ExplainMonthlyKpiData['path']['kpi'];

export function useMonthlyKpiExplanation(month: string, kpi: MonthlyKpi | null) {
  const upcoming = useIncludeUpcoming();

  return useQuery<MonthlyKpiExplanation>({
    enabled: kpi !== null && upcoming.ready,
    queryKey: ['monthly-kpi-explanation', month, kpi, upcoming.includeUpcoming],
    queryFn: async ({ signal }) => {
      const result = await explainMonthlyKpi({
        path: { kpi: kpi! },
        query: { month, includeUpcoming: upcoming.includeUpcoming },
        signal,
      });
      return unwrap(result, problemError);
    },
  });
}
