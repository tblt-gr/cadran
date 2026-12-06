import type { PeriodFlow } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import cardStyles from '@/features/budget/monthly-budget/money-flow/MonthlyFlowCard.module.css';
import { excludedText } from './periodFlowText';

/** The divisor, the months left out and the scheduled rows of the flow on screen. */
export function PeriodFlowNotes({ flow }: { flow: PeriodFlow }) {
  const { i18n, t } = useTranslation();

  return (
    <>
      <p className={cardStyles.description}>
        {t(`reports.flow.counted.${flow.mode}`, { count: flow.monthCount })}
        {flow.excludedMonths.length > 0
          ? ` ${t('reports.flow.notCounted', { months: excludedText(flow.excludedMonths, i18n.language, t) })}`
          : null}
      </p>
      {flow.pendingCount > 0 ? (
        <p className={cardStyles.description}>
          {t('budget.monthly.pending', { count: flow.pendingCount })}
        </p>
      ) : null}
      {flow.savingsTransfersExceed ? (
        <p className={cardStyles.description}>{t('reports.flow.savingsExceed')}</p>
      ) : null}
    </>
  );
}
