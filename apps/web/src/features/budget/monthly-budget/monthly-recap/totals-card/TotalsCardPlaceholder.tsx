import { useTranslation } from 'react-i18next';
import { MoneyValue } from '@/components/ui/money-value/MoneyValue';
import { MetricLabelButton } from './MetricLabelButton';
import { RECAP_KPIS } from './recapKpis';
import { RecapSettingsButton } from './RecapSettingsButton';
import { TotalsSection } from './TotalsSection';
import totalsStyles from './TotalsCard.module.css';

const TOTAL_LABELS = RECAP_KPIS.map((kpi) => `reports.metrics.${kpi}` as const);

/** One TotalsCard row: the metric name and its explain button are real, the value pending. */
function PendingMetricRow({ label }: { label?: string }) {
  return (
    <li className={totalsStyles.row}>
      <div className={totalsStyles.withGoals}>
        <MetricLabelButton disabled label={label ?? null} />
        <MoneyValue skeletonClassName={totalsStyles.amountSkeleton} value={null} />
        <span className={totalsStyles.goal} />
      </div>
    </li>
  );
}

/** Mirrors TotalsCard element for element; MonthlyRecap also shows it while preferences load. */
export function TotalsCardPlaceholder() {
  const { t } = useTranslation();
  return (
    <section className={`card ${totalsStyles.panel}`}>
      <header className={totalsStyles.heading}>
        <div className={totalsStyles.headingTitle}>
          <div className={totalsStyles.titleGroup}>
            <h3>{t('budget.monthly.recap.totals.title')}</h3>
          </div>
          <RecapSettingsButton disabled />
        </div>
      </header>
      <TotalsSection goalHead title={t('budget.monthly.recap.totals.flows')}>
        {TOTAL_LABELS.map((label) => (
          <PendingMetricRow key={label} label={t(label)} />
        ))}
      </TotalsSection>
      <TotalsSection goalHead title={t('budget.monthly.recap.totals.axes')}>
        <PendingMetricRow />
        <PendingMetricRow />
      </TotalsSection>
      <TotalsSection goalHead title={t('budget.monthly.recap.totals.categories')}>
        <PendingMetricRow />
        <PendingMetricRow />
        <PendingMetricRow />
      </TotalsSection>
    </section>
  );
}
