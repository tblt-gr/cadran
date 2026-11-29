import type { AnnualReport, MultiYearTopExpenseCategories } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { SkeletonBlock, SkeletonChartArea } from '@/components/ui/skeleton/Skeleton';
import { GroupingModeToggle } from '@/features/account-groups/grouping-mode/GroupingModeToggle';
import { AnnualCharts } from '@/features/reports/annual/AnnualCharts';
import { ChartFrame } from '@/features/reports/annual/ChartFrame';
import styles from '@/features/reports/annual/AnnualCharts.module.css';
import skeletonStyles from './MultiYearSkeleton.module.css';

/**
 * One overview for the whole range: the server's top expense categories over every selected year,
 * and the allocation at the end of the last year.
 */
export function MultiYearOverview({
  from,
  reports,
  to,
  topExpenseCategories,
}: {
  /** Null while the range is not known yet. */
  from: number | null;
  reports: AnnualReport[] | null;
  to: number | null;
  topExpenseCategories?: MultiYearTopExpenseCategories;
}) {
  const { t } = useTranslation();
  const title = from === null || to === null ? null : t('reports.multiYear.overview', { from, to });
  const last = reports?.[reports.length - 1];

  return (
    <section aria-label={title ?? undefined}>
      <h2>{title ?? <SkeletonBlock className={skeletonStyles.heading} />}</h2>
      {last && topExpenseCategories ? (
        <AnnualCharts
          includeTrends={false}
          period={{ from: `${from}-01-01`, to: `${to}-12-31` }}
          report={{
            ...last,
            charts: { ...last.charts, topExpenseCategories },
          }}
          topQuality={topExpenseCategories.quality}
        />
      ) : (
        <div className={styles.grid}>
          <ChartFrame title={t('reports.annual.charts.topCategories')}>
            <SkeletonChartArea />
          </ChartFrame>
          <ChartFrame
            actions={<GroupingModeToggle disabled mode="PRIMARY" onChange={() => undefined} />}
            title={t('reports.annual.charts.allocation')}
          >
            <SkeletonChartArea />
          </ChartFrame>
        </div>
      )}
    </section>
  );
}
