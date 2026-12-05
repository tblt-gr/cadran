import { readGoalEvaluation } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';
import { ProblemError, unwrap } from '@/lib/apiRequest';
import { monthOf } from '@/lib/month';
import { goalRequestError } from './goalError';

/**
 * One goal at its current period (the workspace month for a monthly goal, its year for a yearly
 * one), without loading the other goals. The current month is in the key so a month change reads
 * again; the `goal-evaluations` family keeps the goal and upcoming invalidations.
 */
export function useGoalEvaluation(goalId: string) {
  const month = monthOf(useWorkspaceToday());

  return useQuery({
    queryKey: ['goal-evaluations', 'single', goalId, month],
    queryFn: async ({ signal }) => {
      const result = await readGoalEvaluation({ path: { id: goalId }, signal });
      return unwrap(result, goalRequestError);
    },
  });
}

/** The goal no longer exists, belongs to another workspace, or does not cover its current period. */
export function goalIsUnavailable(error: unknown): boolean {
  return error instanceof ProblemError && (error.status === 404 || error.status === 422);
}
