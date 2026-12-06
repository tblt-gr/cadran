import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@/components/ui/segmented-control/SegmentedControl';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { FlowDiagram } from '@/features/budget/monthly-budget/money-flow/FlowDiagram';
import { buildFlowModel } from '@/features/budget/monthly-budget/money-flow/flowModel';
import type { FlowContext } from '@/features/budget/monthly-budget/money-flow/flowPresentation';
import { FlowTable } from '@/features/budget/monthly-budget/money-flow/FlowTable';
import { FlowUnitControl } from '@/features/budget/monthly-budget/money-flow/FlowUnitControl';
import { useFlowUnit } from '@/features/budget/monthly-budget/money-flow/useFlowUnit';
import cardStyles from '@/features/budget/monthly-budget/money-flow/MonthlyFlowCard.module.css';
import { useInView } from '@/hooks/use-in-view';
import { PeriodFlowNotes } from './PeriodFlowNotes';
import { countedDays, monthWithYear } from './periodFlowText';
import { useFlowMode } from './useFlowMode';
import { usePeriodFlow, type FlowPeriod } from './usePeriodFlow';
import styles from './PeriodFlowCard.module.css';

interface PeriodFlowCardProps {
  /** False while the page loads: the card keeps its skeleton and its toggle stays disabled. */
  enabled?: boolean;
  /** Null while the page does not know its period. */
  period: FlowPeriod | null;
  title: string;
}

/** The money flow of a year or of several, in total or per month; requested only once in view. */
export function PeriodFlowCard({ enabled = true, period, title }: PeriodFlowCardProps) {
  const { i18n, t } = useTranslation();
  const titleId = useId();
  const { ref, seen } = useInView<HTMLElement>();
  const [mode, setMode] = useFlowMode();
  const [unit, setUnit] = useFlowUnit();
  const query = usePeriodFlow(period, mode, seen && enabled);
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  const flow = query.data ?? null;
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
  // The figures on screen name themselves: during a switch they are still those of the other mode.
  const shownMode = flow?.mode ?? mode;
  const averaged = shownMode === 'MONTHLY_AVERAGE';
  const context: FlowContext = {
    assetCode: flow?.total.income.assetCode ?? null,
    axis: null,
    language: i18n.language,
    period: flow === null ? { from: '', to: '' } : countedDays(flow),
    t,
    unit,
  };
  const reason = flow?.total.income.reason;

  return (
    <section aria-labelledby={titleId} className={`card ${cardStyles.card}`} ref={ref}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h3 id={titleId}>{title}</h3>
          <p className={cardStyles.description}>
            {period === null ? (
              <SkeletonBlock className={styles.subtitleSkeleton} />
            ) : (
              t(`reports.flow.subtitle.${shownMode}`, {
                from: monthWithYear(period.from, i18n.language),
                to: monthWithYear(period.to, i18n.language),
              })
            )}
          </p>
        </div>
        <div className={styles.controls}>
          <SegmentedControl
            disabled={!enabled || period === null}
            label={t('reports.flow.mode')}
            onChange={setMode}
            options={[
              { value: 'TOTAL', label: t('reports.flow.total') },
              { value: 'MONTHLY_AVERAGE', label: t('reports.flow.monthlyAverage') },
            ]}
            value={mode}
          />
          <FlowUnitControl disabled={!enabled || period === null} onChange={setUnit} value={unit} />
        </div>
      </header>
      {query.isError ? (
        <div className={cardStyles.state} role="alert">
          <p>{t('reports.flow.error')}</p>
          <button className="secondary-action" onClick={() => void query.refetch()} type="button">
            {t('foundation.retry')}
          </button>
        </div>
      ) : (
        <>
          {flow === null ? null : <PeriodFlowNotes flow={flow} />}
          {!seen ? (
            <div className={cardStyles.plotSkeleton} />
          ) : (
            <div aria-busy={query.isPlaceholderData || undefined} className={styles.body}>
              <FlowDiagram
                chartTitle={t('reports.flow.chart')}
                context={context}
                flow={flow}
                listLabel={t('reports.flow.list')}
                mixedReason={
                  flow?.quality === 'MISSING'
                    ? t(
                        reason === 'MIXED_METRIC_POLICIES'
                          ? 'reports.flow.mixedPolicies'
                          : 'budget.monthly.flow.mixedAssets',
                      )
                    : null
                }
                model={model}
                onToggle={toggle}
                status={enabled ? t('reports.flow.loading') : null}
              />
            </div>
          )}
          <FlowTable
            averaged={averaged}
            caption={t('reports.flow.tableCaption')}
            context={context}
            flow={flow}
          />
        </>
      )}
    </section>
  );
}
