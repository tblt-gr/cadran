import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useInView } from '@/hooks/use-in-view';
import type { BudgetAxis } from '@/features/budget/monthly-budget/budgetPeriod';
import { monthBounds } from '@/features/budget/monthly-budget/expense-donut/expenseTransactionsHref';
import { FlowDiagram } from './FlowDiagram';
import { buildFlowModel } from './flowModel';
import { FlowTable } from './FlowTable';
import { FlowUnitControl } from './FlowUnitControl';
import { useFlowUnit } from './useFlowUnit';
import type { FlowContext } from './flowPresentation';
import { useMonthlyFlow } from './useMonthlyFlow';
import styles from './MonthlyFlowCard.module.css';

interface MonthlyFlowCardProps {
  axis: BudgetAxis | null;
  /** False while the page does not know its month yet: the card then keeps its skeleton. */
  enabled?: boolean;
  month: string;
}

/** Where the month's income went through the category tree; requested only once the card is in view. */
export function MonthlyFlowCard({ axis, enabled = true, month }: MonthlyFlowCardProps) {
  const { i18n, t } = useTranslation();
  const { ref, seen } = useInView<HTMLElement>();
  const query = useMonthlyFlow(month, axis, seen && enabled);
  const [unit, setUnit] = useFlowUnit();
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  const flow = query.data ?? null;
  const titleId = 'monthly-flow-title';
  const context: FlowContext = {
    assetCode: flow?.total.income.assetCode ?? null,
    axis,
    language: i18n.language,
    period: monthBounds(month),
    t,
    unit,
  };
  const model = useMemo(
    () => (flow === null ? null : buildFlowModel(flow, toggled)),
    [flow, toggled],
  );
  const toggle = (id: string) =>
    setToggled((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const heading = (
    <header className={styles.header}>
      <div className={styles.heading}>
        <h3 id={titleId}>{t('budget.monthly.flow.title')}</h3>
        <p className={styles.description}>{t('budget.monthly.flow.description')}</p>
      </div>
      <FlowUnitControl disabled={!enabled || flow === null} onChange={setUnit} value={unit} />
    </header>
  );

  if (query.isError) {
    return (
      <section aria-labelledby={titleId} className={`card ${styles.card}`} ref={ref}>
        {heading}
        <div className={styles.state} role="alert">
          <p>{t('budget.monthly.flow.error')}</p>
          <button className="secondary-action" onClick={() => void query.refetch()} type="button">
            {t('foundation.retry')}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby={titleId} className={`card ${styles.card}`} ref={ref}>
      {heading}
      {flow !== null && flow.pendingCount > 0 ? (
        <p className={styles.description}>
          {t('budget.monthly.pending', { count: flow.pendingCount })}
        </p>
      ) : null}
      {flow?.savingsTransfersExceed ? (
        <p className={styles.description}>{t('budget.monthly.flow.savingsExceed')}</p>
      ) : null}
      {!seen ? (
        // Nothing is loading yet: the room is reserved, without a skeleton that would never end.
        <div className={styles.plotSkeleton} />
      ) : (
        <FlowDiagram
          chartTitle={t('budget.monthly.flow.chart')}
          context={context}
          flow={flow}
          listLabel={t('budget.monthly.flow.list')}
          mixedReason={flow?.quality === 'MISSING' ? t('budget.monthly.flow.mixedAssets') : null}
          model={model}
          onToggle={toggle}
          // The page announces its own first load; the card only speaks when it loads alone.
          status={enabled ? t('budget.monthly.flow.loading') : null}
        />
      )}
      <FlowTable caption={t('budget.monthly.flow.tableCaption')} context={context} flow={flow} />
    </section>
  );
}
