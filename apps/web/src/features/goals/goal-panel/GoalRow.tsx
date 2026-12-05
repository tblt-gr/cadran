import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { GoalDetailModal } from '@/features/goals/goal-detail/GoalDetailModal';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { useGoalSelection } from '@/features/goals/bulk-selection/goalSelectionContext';
import { InfoButton } from '@/components/ui/info-button/InfoButton';
import { MoneyValue } from '@/components/ui/money-value/MoneyValue';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { formatEvaluationFigure } from '@/features/goals/goalFormat';
import { GoalEvaluationBadge } from './GoalEvaluationBadge';
import { goalPin } from '@/features/pins/dashboardPins';
import { PinToggle, PinTogglePlaceholder } from '@/features/pins/pin-toggle/PinToggle';
import { goalTone, type GoalRowModel } from './goalPanelModel';
import { GoalProgressBar } from './GoalProgressBar';
import { goalRecurrence } from './goalRecurrence';
import { GoalRowActions, type GoalRowHandlers } from './GoalRowActions';
import { useGoalScopeLabel } from './useGoalScopeLabel';
import styles from './GoalPanel.module.css';

interface Props {
  /** Absent while the evaluations load: every value becomes a block, the chrome stays. */
  row: GoalRowModel | null;
  handlers: GoalRowHandlers;
}

/** One evaluated goal. The panel renders the server status and figures; it never compares them. */
export function GoalRow({ row, handlers }: Props) {
  const { t, i18n } = useTranslation();
  const scopeLabel = useGoalScopeLabel();
  const selection = useGoalSelection();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const evaluation = row?.evaluation ?? null;
  const summary = row?.summary ?? null;
  const target = evaluation ? formatEvaluationFigure(evaluation.target, i18n.language) : null;
  const achieved = evaluation ? formatEvaluationFigure(evaluation.achieved, i18n.language) : null;
  const figure = (value: string | null) =>
    evaluation === null ? (
      <MoneyValue value={null} />
    ) : value === null ? (
      <EmptyValue label={t('goals.noValue')} />
    ) : (
      <MoneyValue value={value} />
    );

  const tone = evaluation ? goalTone(evaluation) : null;

  return (
    <li
      className={styles.row}
      data-goal-id={evaluation?.goalId}
      data-tone={tone ?? undefined}
      tabIndex={evaluation ? -1 : undefined}
    >
      <div className={styles.rowHead}>
        {selection?.active && summary ? (
          <label className={styles.selectionControl}>
            <input
              aria-label={t('goals.bulk.selectGoal', { label: summary.label })}
              checked={selection.selected.has(summary.id)}
              disabled={!selection.selected.has(summary.id) && selection.selected.size >= 100}
              onChange={() => selection.toggle(summary.id)}
              type="checkbox"
            />
          </label>
        ) : null}
        <h4>
          {evaluation ? (
            <button className={styles.goalLink} onClick={() => setDetailsOpen(true)} type="button">
              {evaluation.label}
            </button>
          ) : (
            <SkeletonBlock className={styles.labelBlock} />
          )}
        </h4>
        <div className={styles.rowEnd}>
          {evaluation ? (
            <GoalEvaluationBadge evaluation={evaluation} />
          ) : (
            <SkeletonBlock className={styles.badgeBlock} />
          )}
          <InfoButton
            aria-haspopup="dialog"
            disabled={evaluation === null}
            label={t('goals.panel.explain', { label: evaluation?.label ?? '' })}
            onClick={() => setDetailsOpen(true)}
          />
          {evaluation ? (
            <PinToggle label={evaluation.label} pin={goalPin(evaluation.goalId)} />
          ) : (
            <PinTogglePlaceholder />
          )}
          {summary ? <GoalRowActions goal={summary} handlers={handlers} /> : null}
        </div>
      </div>
      <div className={styles.progress}>
        <GoalProgressBar evaluation={evaluation} />
        <p className={`money ${styles.figures}`}>
          <span className={styles.achieved}>{figure(achieved)}</span> / {figure(target)}
        </p>
      </div>
      <p className={styles.meta}>
        {evaluation ? (
          [
            scopeLabel(evaluation, summary),
            summary ? goalRecurrence(summary, t, i18n.language) : null,
          ]
            .filter(Boolean)
            .join(' · ')
        ) : (
          <SkeletonBlock className={styles.metaBlock} />
        )}
      </p>
      {evaluation?.pace ? (
        <p className={styles.pace}>{t(`goals.panel.pace.${evaluation.pace.status}`)}</p>
      ) : null}
      {evaluation?.status === 'MET' && evaluation.withinTolerance === true ? (
        <p className={styles.note}>{t('goals.panel.metWithinTolerance')}</p>
      ) : null}
      {evaluation?.status === 'NOT_CALCULABLE' && evaluation.reason !== null ? (
        <p className={styles.note}>{t(`goals.panel.reasons.${evaluation.reason}`)}</p>
      ) : null}
      {detailsOpen && evaluation ? (
        <GoalDetailModal
          goalId={evaluation.goalId}
          label={evaluation.label}
          evaluation={evaluation}
          period={row?.period ?? ''}
          replaced={row?.replaced ?? []}
          close={() => setDetailsOpen(false)}
        />
      ) : null}
    </li>
  );
}
