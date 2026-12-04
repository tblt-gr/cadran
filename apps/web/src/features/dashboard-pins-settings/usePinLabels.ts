import type { GoalSummary } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';
import { useGoalSummaries } from '@/features/goals/goal-panel/useGoalPanelData';
import { monthOf } from '@/lib/month';
import type { DashboardPin } from '@/features/pins/dashboardPins';

/** A goal is still offered while its last period is not past, like the dashboard card needs it. */
function stillRuns(goal: GoalSummary, month: string): boolean {
  if (goal.endPeriod === null) return true;
  return goal.endPeriod >= (goal.periodicity === 'YEARLY' ? month.slice(0, 4) : month);
}

/**
 * Names the pinned entries and lists the goals that can still be pinned. A pinned goal missing
 * from the list (deleted or ended) keeps its place under a neutral name until it is removed.
 */
export function usePinLabels(enabled: boolean) {
  const { t } = useTranslation();
  const month = monthOf(useWorkspaceToday());
  const goals = useGoalSummaries(enabled);
  const byId = new Map((goals.goals ?? []).map((goal) => [goal.id, goal]));

  return {
    goalsPending: goals.pending,
    goalsFailed: goals.failed,
    retryGoals: goals.retry,
    pinnableGoals: (goals.goals ?? []).filter((goal) => stillRuns(goal, month)),
    /** `null` while the goals load, so the row shows a block rather than a wrong name. */
    labelOf(pin: DashboardPin): string | null {
      if (pin.kind === 'KPI') return t(`reports.metrics.${pin.key}`);
      if (goals.pending) return null;
      return byId.get(pin.goalId)?.label ?? t('dashboard.pins.goalUnavailable');
    },
  };
}
