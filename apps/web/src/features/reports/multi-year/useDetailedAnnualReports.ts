import type { AnnualReport } from '@cadran/api-client';
import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import { annualReportQueryOptions } from '@/features/reports/annual/useAnnualReport';

export interface DetailedAnnualReportsResult {
  /** True when a year is missing and one of the requests failed. */
  failed: boolean;
  pending: boolean;
  /** Every year in order, null while one is missing; the same array while no year's data changes. */
  reports: AnnualReport[] | null;
  results: UseQueryResult<AnnualReport>[];
}

// Declared once so that react-query only recombines when a result changes.
function combine(results: UseQueryResult<AnnualReport>[]): DetailedAnnualReportsResult {
  const loaded = results.flatMap((result) => (result.data ? [result.data] : []));
  const complete = loaded.length === results.length;

  return {
    failed: !complete && results.some((result) => result.isError),
    pending: results.some((result) => result.isPending),
    reports: complete && results.length > 0 ? loaded : null,
    results,
  };
}

/** The annual report of every year of the range, one request per year. */
export function useDetailedAnnualReports(years: readonly number[]): DetailedAnnualReportsResult {
  return useQueries({
    queries: years.map((year) => annualReportQueryOptions(year, 'exclude')),
    combine,
  });
}
