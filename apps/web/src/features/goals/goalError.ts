import { type FailedResult, type ProblemBody, ProblemError } from '@/lib/apiRequest';
import type { GoalProblem } from '@cadran/api-client';

import { classifyProblem } from '@/lib/apiProblem';

export type GoalErrorKind =
  | 'conflict'
  | 'correction_span_exceeded'
  | 'correction_reason_required'
  | 'emergency_fund_scope_too_large'
  | 'goal_closed_period'
  | 'goal_covers_closed_period'
  | 'goal_limit_reached'
  | 'goal_version_limit'
  | 'invalid_emergency_fund_account'
  | 'invalid_emergency_fund_category'
  | 'invalid'
  | 'invalid_goal_tolerance'
  | 'invalid_goal_schedule'
  | 'invalid_effective_month'
  | 'invalid_schedule_preview'
  | 'linear_schedule_impossible'
  | 'network'
  | 'schedule_negative_part'
  | 'schedule_part_count'
  | 'schedule_precision_exceeded'
  | 'schedule_sum_mismatch'
  | 'unauthorized';

export interface GoalScheduleMismatch {
  expected: string;
  actual: string;
  difference: string;
}

/** Problem `code` values mapped straight to a display kind, ranked above the HTTP status. */
const CODE_KINDS: Record<string, GoalErrorKind> = {
  invalid_goal_tolerance: 'invalid_goal_tolerance',
  correction_reason_required: 'correction_reason_required',
  correction_span_exceeded: 'correction_span_exceeded',
  emergency_fund_scope_too_large: 'emergency_fund_scope_too_large',
  goal_closed_period: 'goal_closed_period',
  goal_covers_closed_period: 'goal_covers_closed_period',
  goal_limit_reached: 'goal_limit_reached',
  goal_version_limit: 'goal_version_limit',
  invalid_emergency_fund_account: 'invalid_emergency_fund_account',
  invalid_emergency_fund_category: 'invalid_emergency_fund_category',
  invalid_goal_schedule: 'invalid_goal_schedule',
  invalid_effective_month: 'invalid_effective_month',
  invalid_schedule_preview: 'invalid_schedule_preview',
  linear_schedule_impossible: 'linear_schedule_impossible',
  schedule_negative_part: 'schedule_negative_part',
  schedule_part_count: 'schedule_part_count',
  schedule_precision_exceeded: 'schedule_precision_exceeded',
  schedule_sum_mismatch: 'schedule_sum_mismatch',
};

/** A refused goal request, classified by problem code before status. */
export class GoalRequestError extends ProblemError {
  readonly kind: GoalErrorKind;
  readonly mismatch: GoalScheduleMismatch | null;
  declare readonly problem: (ProblemBody & GoalProblem) | undefined;

  constructor(result: FailedResult) {
    super(result, 'Goal');
    const problem = this.problem;
    const kind = classifyProblem(this.status, this.code, CODE_KINDS);
    // Goals are keyed by problem `code`, so the shared stale version type never
    // matches: a stale answer is a plain conflict here.
    this.kind = kind === 'stale' ? 'conflict' : kind;
    this.mismatch =
      problem?.expected !== undefined &&
      problem.actual !== undefined &&
      problem.difference !== undefined
        ? { expected: problem.expected, actual: problem.actual, difference: problem.difference }
        : null;
  }
}

export function goalRequestError(result: FailedResult): GoalRequestError {
  return new GoalRequestError(result);
}

export function goalErrorKind(error: unknown, failed: boolean): GoalErrorKind | null {
  return error instanceof GoalRequestError ? error.kind : failed ? 'network' : null;
}

export function goalErrorMismatch(error: unknown): GoalScheduleMismatch | null {
  return error instanceof GoalRequestError ? error.mismatch : null;
}
