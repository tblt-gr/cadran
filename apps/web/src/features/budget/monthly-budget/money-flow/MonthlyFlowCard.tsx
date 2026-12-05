import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { SkeletonChartArea, SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { useInView } from '@/hooks/use-in-view';
import { useMediaQuery } from '@/hooks/use-media-query';
import { compareDecimals } from '@/lib/decimal';
import type { BudgetAxis } from '@/features/budget/monthly-budget/budgetPeriod';
import { monthBounds } from '@/features/budget/monthly-budget/expense-donut/expenseTransactionsHref';
import { FlowList } from './FlowList';
import { buildFlowModel } from './flowModel';
import { FlowSankey } from './FlowSankey';
import { FlowTable } from './FlowTable';
import { describeLink, drawNodes, type FlowContext } from './flowPresentation';
import { sankeyGeometry } from './flowDrawing';
import { useMonthlyFlow } from './useMonthlyFlow';
import styles from './MonthlyFlowCard.module.css';

const PHONE = '(max-width: 47.999rem)';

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
  const phone = useMediaQuery(PHONE);
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  const flow = query.data ?? null;
  const titleId = 'monthly-flow-title';
  const context: FlowContext = {
    assetCode: flow?.total.income.assetCode ?? null,
    axis,
    language: i18n.language,
    period: monthBounds(month),
    t,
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
    <>
      <h3 id={titleId}>{t('budget.monthly.flow.title')}</h3>
      <p className={styles.description}>{t('budget.monthly.flow.description')}</p>
    </>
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

  let body;
  if (!seen) {
    // Nothing is loading yet: the room is reserved, without a skeleton that would never end.
    body = <div className={styles.plotSkeleton} />;
  } else if (flow === null || model === null) {
    body = (
      <>
        {/* The page announces its own first load; the card only speaks when it loads alone. */}
        {enabled ? <SkeletonStatus>{t('budget.monthly.flow.loading')}</SkeletonStatus> : null}
        {phone ? (
          <FlowList context={context} nodes={null} onToggle={toggle} />
        ) : (
          <div className={styles.plotSkeleton}>
            <SkeletonChartArea />
          </div>
        )}
      </>
    );
  } else if (flow.quality === 'MISSING') {
    body = (
      <p className={styles.state} role="status">
        <EmptyValue
          label={t('states.notCalculable.label')}
          reason={t('budget.monthly.flow.mixedAssets')}
        />
      </p>
    );
  } else if (flow.nodes.length === 0) {
    body = (
      <p className={styles.state} role="status">
        {t('budget.monthly.recap.empty')}
      </p>
    );
  } else if (phone) {
    body = <FlowList context={context} nodes={model.nodes} onToggle={toggle} />;
  } else {
    const income = flow.total.income.value ?? '0';
    const expenses = flow.total.expenses.value ?? '0';
    const reference = compareDecimals(income, expenses) >= 0 ? income : expenses;
    const geometry = sankeyGeometry(
      model,
      drawNodes(model, context),
      compareDecimals(reference, '0') > 0 ? reference : '1',
      describeLink(flow, context),
    );
    const perColumn = new Map<number, number>();
    for (const entry of model.nodes) {
      perColumn.set(entry.node.columnIndex, (perColumn.get(entry.node.columnIndex) ?? 0) + 1);
    }
    body = (
      <FlowSankey
        columns={Math.max(...perColumn.keys()) + 1}
        links={geometry.links}
        nodes={geometry.nodes}
        onToggle={toggle}
        rows={Math.max(...perColumn.values())}
        showTransactions={(label) => t('budget.monthly.expenseDonut.showTransactions', { label })}
        title={t('budget.monthly.flow.chart')}
      />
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
      {body}
      <FlowTable context={context} flow={flow} />
    </section>
  );
}
