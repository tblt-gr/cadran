import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { CurveChartSkeleton } from '@/components/ui/charts/curve-chart/CurveChartSkeleton';
import { SkeletonChartArea, SkeletonStatus, SkeletonText } from '@/components/ui/skeleton/Skeleton';
import { ChartFrame } from '@/features/reports/annual/ChartFrame';
import { PeriodFlowCard } from '@/features/reports/period-flow/PeriodFlowCard';
import { yearPeriod } from '@/features/reports/period-flow/usePeriodFlow';
import { DetailedReportSkeleton } from './DetailedReportSkeleton';
import { MultiYearOverview } from './MultiYearOverview';
import { MAX_SPAN_YEARS } from './YearRangeSelector';
import chartStyles from './MultiYearCharts.module.css';
import pageStyles from './MultiYearReportPage.module.css';

interface MultiYearSkeletonProps {
  /** The requested or default range once known, so the year labels can be real. */
  range: { from: number; to: number } | null;
}

/** Mirrors the multi-year report while it loads, section by section in the loaded order. */
export function MultiYearSkeleton({ range }: MultiYearSkeletonProps) {
  const { t } = useTranslation();
  // The report shows at most the latest years of a range, as many as the selector can span.
  const count = range ? Math.min(range.to - range.from + 1, MAX_SPAN_YEARS + 1) : 0;
  const years = range
    ? Array.from({ length: count }, (_, index) => range.to - count + 1 + index)
    : null;

  return (
    <div aria-busy="true" className={pageStyles.page} data-testid="multi-year-report-skeleton">
      <SkeletonStatus>{t('reports.loading')}</SkeletonStatus>
      <DetailedReportSkeleton
        announce={false}
        caption={
          range ? t('reports.multiYear.detailedCaption', { from: range.from, to: range.to }) : null
        }
        columns={null}
        years={years}
      />
      <MultiYearChartsSkeleton />
      <MultiYearOverview from={range?.from ?? null} reports={null} to={range?.to ?? null} />
      <PeriodFlowCard
        enabled={false}
        period={range ? yearPeriod(range.from, range.to) : null}
        title={t('reports.flow.periodTitle')}
      />
    </div>
  );
}

/** Mirrors MultiYearCharts element for element: frame titles and data toggles real, plots pending. */
export function MultiYearChartsSkeleton() {
  const { t } = useTranslation();
  return (
    <div className={chartStyles.grid}>
      <ChartFrame
        actions={
          <button
            aria-label={t('reports.multiYear.charts.flowsByYear')}
            className="icon-ghost"
            disabled
            type="button"
          >
            <Icon name="calendar" size={16} />
          </button>
        }
        data={<SkeletonText lines={2} />}
        title={t('reports.multiYear.charts.flows')}
      >
        <SkeletonChartArea />
      </ChartFrame>
      <ChartFrame data={<SkeletonText lines={2} />} title={t('reports.multiYear.charts.netWorth')}>
        <CurveChartSkeleton />
      </ChartFrame>
    </div>
  );
}
