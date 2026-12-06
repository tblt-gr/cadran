import type { AnnualCategoryShare, AnnualReport, Category } from '@cadran/api-client';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { GroupingModeToggle } from '@/features/account-groups/grouping-mode/GroupingModeToggle';
import { allocationEntries } from '@/features/account-groups/grouping-mode/allocationEntries';
import { useGroupingMode } from '@/features/account-groups/grouping-mode/useGroupingMode';
import { paintGroups } from '@/features/account-groups/group-color';
import { useChosenGroupColours } from '@/features/accounts/useChosenGroupColours';
import { displayColour, fillSlots } from '@/lib/default-colours';
import { useCategoryIdentities } from '@/features/categories/useCategoryIdentities';
import { SkeletonChartArea } from '@/components/ui/skeleton/Skeleton';
import { expenseTransactionsHref } from '@/features/budget/monthly-budget/expense-donut/expenseTransactionsHref';
import { lazyComponent } from '@/lib/lazyComponent';
import { monthName } from '@/lib/monthLabel';
import { firstDataMonth, fromFirstDataMonth } from './annualColumns';
import { FlowsDataTable, NetWorthDataTable } from './ChartDataTables';
import { ChartFrame } from './ChartFrame';
import { AnnualDonut, type AnnualDonutItem, type AnnualLegendRow } from './AnnualDonut';
import { AnnualNetWorthChart } from './AnnualNetWorthChart';
import styles from './AnnualCharts.module.css';

// recharts loads on demand, after the report's own figures.
const FlowsChart = lazyComponent(() => import('./FlowsChart'), 'FlowsChart');

const TOP_VISIBLE_ROWS = 6;

/** The report carries each category's colour; its icon comes from the workspace's categories. */
function toRow(
  item: AnnualCategoryShare,
  identities: ReadonlyMap<string, Category> | undefined,
  period: { from: string; to: string },
): AnnualDonutItem & AnnualLegendRow {
  return {
    amount: item.total,
    href: item.categoryId ? expenseTransactionsHref([item.categoryId], period, null) : null,
    icon: item.categoryId ? (identities?.get(item.categoryId)?.effectiveIcon ?? null) : null,
    key: item.categoryId ?? item.label ?? '',
    label: item.label ?? '',
    share: item.share,
  };
}

/** The four datasets come from the backend and do not depend on the selected columns. */
export function AnnualCharts({
  includeTrends = true,
  period,
  report,
  topQuality = null,
}: {
  includeTrends?: boolean;
  /** The days the figures cover, for the links to their transactions; the report's year when absent. */
  period?: { from: string; to: string };
  report: AnnualReport;
  /** How complete the top categories are, stated under their title unless complete. */
  topQuality?: string | null;
}) {
  const { t, i18n } = useTranslation();
  const [mode, setMode] = useGroupingMode('cadran.reports.allocation.grouping', 'PRIMARY');
  const identities = useCategoryIdentities();
  const chosenGroups = useChosenGroupColours();
  const { topExpenseCategories: top, allocation } = report.charts;
  // The series start at the first month with data, not in January of a year that began later.
  const first = firstDataMonth(report.rows);
  const flows = {
    ...report.charts.flows,
    months: fromFirstDataMonth(report.charts.flows.months, first),
  };
  const netWorth = {
    ...report.charts.netWorth,
    months:
      report.charts.netWorth.opening === null
        ? fromFirstDataMonth(report.charts.netWorth.months, first)
        : report.charts.netWorth.months,
  };
  const reasonText = (reason: string | null) =>
    t('reports.annual.notCalculable') +
    (reason ? ` : ${t(`reports.annual.reasons.${reason}`, { defaultValue: reason })}` : '');
  /** Every category is its own slice: the top items followed by the "other"
   * bucket's individual items, exact amount and share each, no summed
   * "Autres" slice. */
  const topItems = [...top.items, ...(top.other?.items ?? [])];
  const categoryFills = fillSlots(topItems.map((item) => item.color));
  const topCategoryRows = topItems.map((item, index) => ({
    ...toRow(
      item,
      identities.data,
      period ?? { from: `${report.year}-01-01`, to: `${report.year}-12-31` },
    ),
    color: categoryFills[index],
  }));

  const itemsById = new Map(allocation.items.map((item) => [item.groupId, item]));
  const allocationRows = paintGroups(
    allocationEntries(allocation.items, mode, (amount) => amount),
    chosenGroups,
  ).map((entry) => ({
    amount: entry.value,
    color: displayColour(entry.color) ?? undefined,
    key: entry.groupId,
    label: entry.path,
    reason:
      (mode === 'PARENT'
        ? itemsById.get(entry.groupId)?.reason
        : itemsById.get(entry.groupId)?.directReason) ?? null,
    share: entry.share,
  }));

  return (
    <div className={styles.grid}>
      {includeTrends ? (
        <>
          <ChartFrame
            data={
              <FlowsDataTable
                header={t('reports.annual.month')}
                rows={flows.months.map((month) => ({
                  assetCode: flows.assetCode,
                  cells: month,
                  key: month.month,
                  label: monthName(month.month, i18n.language),
                }))}
              />
            }
            title={t('reports.annual.charts.flows')}
          >
            <Suspense fallback={<SkeletonChartArea />}>
              <FlowsChart flows={flows} />
            </Suspense>
          </ChartFrame>
          <ChartFrame
            data={<NetWorthDataTable netWorth={netWorth} />}
            title={t('reports.annual.charts.netWorth')}
          >
            <AnnualNetWorthChart netWorth={netWorth} />
          </ChartFrame>
        </>
      ) : null}
      <ChartFrame title={t('reports.annual.charts.topCategories')}>
        {topQuality !== null && topQuality !== 'COMPLETE' ? (
          <p className={styles.quality}>
            {`${t('reports.quality')} : ${t(`reports.qualityValues.${topQuality}`, { defaultValue: topQuality })}`}
          </p>
        ) : null}
        {top.reason !== null || top.assetCode === null ? (
          <p>{reasonText(top.reason)}</p>
        ) : (
          <AnnualDonut
            assetCode={top.assetCode}
            label={t('reports.annual.charts.topCategories')}
            legend={topCategoryRows}
            slices={topCategoryRows}
            visibleRows={TOP_VISIBLE_ROWS}
          />
        )}
      </ChartFrame>
      <ChartFrame
        actions={<GroupingModeToggle mode={mode} onChange={setMode} />}
        title={t('reports.annual.charts.allocation')}
      >
        {allocation.reason !== null || allocation.assetCode === null ? (
          <p>{reasonText(allocation.reason)}</p>
        ) : (
          <AnnualDonut
            assetCode={allocation.assetCode}
            label={t('reports.annual.charts.allocation')}
            legend={allocationRows}
            slices={allocationRows.flatMap(({ amount, color, key, label, share }) =>
              amount === null || share === null ? [] : [{ amount, color, key, label, share }],
            )}
          />
        )}
      </ChartFrame>
    </div>
  );
}
