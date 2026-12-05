import { QueryState } from '@/components/ui/query-state/QueryState';
import { Suspense, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { lazyComponent } from '@/lib/lazyComponent';
import { useHeaderTitle } from '@/components/layout/header/HeaderTitleContext';
import { PeriodFlowCard } from '@/features/reports/period-flow/PeriodFlowCard';
import { yearPeriod } from '@/features/reports/period-flow/usePeriodFlow';
import { DetailedAnnualReports } from './DetailedAnnualReports';
import { MultiYearOverview } from './MultiYearOverview';
import { MultiYearChartsSkeleton, MultiYearSkeleton } from './MultiYearSkeleton';
import { useDetailedAnnualReports } from './useDetailedAnnualReports';
import { MultiYearRequestError, useMultiYearReport } from './useMultiYearReport';

import styles from './MultiYearReportPage.module.css';

// recharts loads on demand, after the report's own figures.
const MultiYearCharts = lazyComponent(() => import('./MultiYearCharts'), 'MultiYearCharts');

interface MultiYearReportPageProps {
  /** Opens every year into its months (the toolbar button). */
  expanded: boolean;
  showChanges: boolean;
  /** Workspace-local year, the upper bound of the range. */
  /** Requested range from the URL; null lets the backend apply its own default bounds. */
  range: { from: number; to: number } | null;
  /** Year of the route, which keys the header title. */
  year: number;
}

export function MultiYearReportPage({
  expanded,
  range,
  showChanges,
  year,
}: MultiYearReportPageProps) {
  const { t } = useTranslation();
  const bounds = useMultiYearReport();
  const report = useMultiYearReport(range?.from, range?.to);
  const detailed = useDetailedAnnualReports(report.data?.years.map((item) => item.year) ?? []);
  const kind = report.error instanceof MultiYearRequestError ? report.error.kind : 'network';
  // A range the selector itself cannot construct was still refused by the backend: the
  // toolbar selector stays usable, so the error is only a message, not a replaced screen.
  const boundsForRangeError =
    report.isError && kind === 'invalid' && bounds.data ? bounds.data : null;
  const effectiveRange =
    range ??
    (report.data ? { from: report.data.from, to: report.data.to } : null) ??
    (bounds.data ? { from: bounds.data.from, to: bounds.data.to } : null);
  const title =
    effectiveRange === null
      ? null
      : effectiveRange.from === effectiveRange.to
        ? `${t('reports.multiYear.title')} ${effectiveRange.from}`
        : t('reports.multiYear.caption', { from: effectiveRange.from, to: effectiveRange.to });
  useHeaderTitle(`/budget/${year}`, title);

  let content: ReactNode;
  if (report.isPending) {
    content = <MultiYearSkeleton range={effectiveRange} />;
  } else if (report.isError && boundsForRangeError === null) {
    content = (
      <QueryState
        kind={kind === 'unauthorized' ? 'unauthorized' : 'error'}
        title={
          kind === 'invalid'
            ? t('reports.multiYear.invalidRange')
            : kind === 'unauthorized'
              ? t('reports.unauthorized')
              : t('reports.error')
        }
        onRetry={kind === 'invalid' ? undefined : () => void report.refetch()}
      />
    );
  } else if (report.isError) {
    // The range selector in the toolbar stays usable: only the message sits here.
    content = <QueryState kind="error" title={t('reports.multiYear.invalidRange')} />;
  } else if (report.data.years.length === 0) {
    content = <QueryState kind="empty" title={t('reports.multiYear.empty')} />;
  } else {
    content = (
      <>
        <DetailedAnnualReports
          detailed={detailed}
          expanded={expanded}
          report={report.data}
          showChanges={showChanges}
        />
        {!detailed.failed ? (
          <>
            {detailed.reports ? (
              <Suspense fallback={<MultiYearChartsSkeleton />}>
                <MultiYearCharts annualReports={detailed.reports} report={report.data} />
              </Suspense>
            ) : (
              <MultiYearChartsSkeleton />
            )}
            <MultiYearOverview
              from={report.data.from}
              reports={detailed.reports}
              to={report.data.to}
              topExpenseCategories={report.data.topExpenseCategories}
            />
          </>
        ) : null}
        <PeriodFlowCard
          period={yearPeriod(report.data.from, report.data.to)}
          title={t('reports.flow.periodTitle')}
        />
      </>
    );
  }

  return <div className={styles.page}>{content}</div>;
}
