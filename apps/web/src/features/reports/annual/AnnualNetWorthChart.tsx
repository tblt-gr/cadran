import type { AnnualNetWorthSeries } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { CurveChart, type CurvePoint } from '@/components/ui/charts/curve-chart/CurveChart';
import { netWorthCurvePoint } from './netWorthCurvePoint';
import { netWorthPoints } from './netWorthPoints';
import styles from './AnnualCharts.module.css';
import { monthName, shortMonthYearLabel } from '@/lib/monthLabel';

/** Year-end net worth per month, drawn like the dashboard curve from the backend's exact strings. */
export function AnnualNetWorthChart({ netWorth }: { netWorth: AnnualNetWorthSeries }) {
  const { i18n, t } = useTranslation();
  const points: CurvePoint[] = netWorthPoints(netWorth).map(({ isOpening, point }) =>
    netWorthCurvePoint({
      assetCode: netWorth.assetCode,
      key: point.month,
      label: isOpening
        ? shortMonthYearLabel(point.month, i18n.language)
        : monthName(point.month, i18n.language),
      locale: i18n.language,
      notCalculable: t('reports.annual.notCalculable'),
      reason: point.value.reason
        ? t(`reports.annual.reasons.${point.value.reason}`, { defaultValue: point.value.reason })
        : null,
      value: point.value.value,
    }),
  );

  return (
    <div className={styles.netWorth}>
      <CurveChart
        label={t('reports.annual.charts.netWorth')}
        points={points}
        timeAxisLabel={t('reports.annual.month')}
        valueAxisLabel={t('reports.annual.indicators.endNetWorth')}
      />
    </div>
  );
}
