import { useTranslation } from 'react-i18next';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';
import { GoalEvaluationBadge } from '@/features/goals/goal-panel/GoalEvaluationBadge';
import { formatEvaluationFigure } from '@/features/goals/goalFormat';
import { goalIsUnavailable, useGoalEvaluation } from '@/features/goals/useGoalEvaluation';
import { formatMonthLabel } from '@/lib/monthLabel';
import { monthOf } from '@/lib/month';
import { MetricCard } from './MetricCard';
import styles from './MetricCard.module.css';

interface GoalMetricCardProps {
  goalId: string;
  /** Present for the owner only: the card of a goal that is gone can then be removed. */
  onRemove: (() => void) | null;
}

/** A pinned goal at its current period, rendered from the server evaluation: figures, status, period. */
export function GoalMetricCard({ goalId, onRemove }: GoalMetricCardProps) {
  const { i18n, t } = useTranslation();
  const month = monthOf(useWorkspaceToday());
  const goal = useGoalEvaluation(goalId);
  const id = `pinned-card-goal-${goalId}`;

  if (goal.isPending) {
    return (
      <MetricCard
        description={null}
        icon="goals"
        id={id}
        title={null}
        tone="positive"
        value={{ kind: 'loading' }}
      />
    );
  }
  if (goal.isError) {
    const gone = goalIsUnavailable(goal.error);
    return (
      <MetricCard
        description={null}
        footer={
          gone ? (
            onRemove ? (
              <button className="secondary-action" onClick={onRemove} type="button">
                {t('dashboard.pins.remove')}
              </button>
            ) : null
          ) : (
            <button className="secondary-action" onClick={() => void goal.refetch()} type="button">
              {t('actions.retry')}
            </button>
          )
        }
        icon="alert"
        id={id}
        title={t('dashboard.pins.goalTitle')}
        tone="warning"
        value={{
          kind: 'unavailable',
          text: gone ? t('dashboard.pins.goalUnavailable') : t('states.error.title'),
        }}
      />
    );
  }

  const evaluation = goal.data;
  const achieved = formatEvaluationFigure(evaluation.achieved, i18n.language);
  const target = formatEvaluationFigure(evaluation.target, i18n.language);
  // The server status alone decides the colour: a respected ceiling is below its limit and met.
  const achievedTone =
    evaluation.status === 'MET'
      ? styles.positive
      : evaluation.status === 'MISSED'
        ? styles.negative
        : undefined;
  const period =
    evaluation.periodicity === 'YEARLY'
      ? t('dashboard.pins.currentYear', { year: month.slice(0, 4) })
      : t('dashboard.currentMonth', { month: formatMonthLabel(month, i18n.language) });

  return (
    <MetricCard
      description={period}
      footer={<GoalEvaluationBadge evaluation={evaluation} />}
      icon="goals"
      id={id}
      title={evaluation.label}
      tone="positive"
      value={
        achieved === null
          ? { kind: 'unavailable', text: t('states.notCalculable.label') }
          : {
              kind: 'money',
              text: (
                <>
                  <span className={achievedTone}>{achieved}</span>
                  {` / ${target ?? t('goals.noValue')}`}
                </>
              ),
            }
      }
    />
  );
}
