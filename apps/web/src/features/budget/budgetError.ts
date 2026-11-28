import { type FailedResult, ProblemError } from '@/lib/apiRequest';
import { classifyProblem } from '@/lib/apiProblem';

export type BudgetErrorKind = 'conflict' | 'invalid' | 'network' | 'unauthorized';

export class BudgetRequestError extends ProblemError {
  readonly kind: BudgetErrorKind;

  constructor(result: FailedResult) {
    super(result, 'Budget');
    const kind = classifyProblem<never>(this.status, undefined, {});
    // No problem type is read here, so a stale version is a plain conflict.
    this.kind = kind === 'stale' ? 'conflict' : kind;
  }
}

export function budgetRequestError(result: FailedResult): BudgetRequestError {
  return new BudgetRequestError(result);
}

export function budgetErrorKind(error: unknown, failed: boolean): BudgetErrorKind | null {
  return error instanceof BudgetRequestError ? error.kind : failed ? 'network' : null;
}
