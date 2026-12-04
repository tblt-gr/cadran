import { useTranslation } from 'react-i18next';
import {
  reasonKeys,
  type RecapMetric,
} from '@/features/budget/monthly-budget/monthly-recap/totals-card/recapMetric';
import {
  RATE_KPIS,
  type RecapKpi,
} from '@/features/budget/monthly-budget/monthly-recap/totals-card/recapKpis';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';
import { useMonthlyReport } from '@/features/reports/useMonthlyReport';
import { formatAmount } from '@/lib/decimal';
import { formatRatioPercentage } from '@/lib/formatRatioPercentage';
import { formatMonthLabel } from '@/lib/monthLabel';
import { monthOf } from '@/lib/month';
import { INDICATOR_CARDS } from './indicatorCard';
import { MetricCard } from './MetricCard';

type CardValue = Parameters<typeof MetricCard>[0]['value'];

/**
 * A flow indicator of the workspace's current month, as the monthly projection states it: the
 * figure and its reason are the report's own, never recomputed here.
 */
export function IndicatorMetricCard({ kpi }: { kpi: RecapKpi }) {
  const { i18n, t } = useTranslation();
  const month = monthOf(useWorkspaceToday());
  const report = useMonthlyReport(month);
  const metric = report.data?.[kpi];
  const rate = RATE_KPIS.includes(kpi);
  const monthLabel = t('dashboard.currentMonth', { month: formatMonthLabel(month, i18n.language) });
  // The card carries the mention itself: a planned row is in this figure, not yet booked.
  const period =
    report.data?.includesUpcoming && report.data.upcomingCount > 0
      ? t('dashboard.withUpcoming', { period: monthLabel })
      : monthLabel;
  const style = INDICATOR_CARDS[kpi];

  let value: CardValue;
  let reason: string | null = null;
  if (report.isPending) {
    value = { kind: 'loading' };
  } else if (report.isError || metric === undefined) {
    value = { kind: 'unavailable', text: t('states.error.title') };
  } else if (metric.value === null || (metric.assetCode === null && !rate)) {
    value = { kind: 'unavailable', text: t('states.notCalculable.label') };
    reason =
      metric.reason === null
        ? rate
          ? t('states.notCalculable.reason')
          : null
        : t(reasonKeys[metric.reason as NonNullable<RecapMetric['reason']>]);
  } else {
    value = {
      kind: 'money',
      text:
        metric.assetCode === null
          ? formatRatioPercentage(metric.value, i18n.language)
          : formatAmount(metric.value, metric.assetCode, i18n.language),
    };
  }
  const unavailable = value.kind === 'unavailable';

  return (
    <MetricCard
      description={reason ?? period}
      icon={unavailable && reason !== null ? 'alert' : style.icon}
      id={`pinned-card-${kpi}`}
      title={t(`reports.metrics.${kpi}`)}
      tone={unavailable && reason !== null ? 'warning' : style.tone}
      value={value}
    />
  );
}
