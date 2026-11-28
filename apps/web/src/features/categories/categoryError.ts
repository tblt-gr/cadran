import { type FailedResult, ProblemError } from '@/lib/apiRequest';
import type { CategoryImpactBlocker, CategoryOperationProblem, Problem } from '@cadran/api-client';

import { classifyProblem } from '@/lib/apiProblem';

export type CategoryErrorKind =
  'conflict' | 'invalid' | 'network' | 'periodClosed' | 'refused' | 'unauthorized';

const OPERATION_REFUSED = '/problems/category-operation-refused';

/**
 * A refused category request, classified by its RFC 9457 problem type rather
 * than by its status alone: an impact refusal and an invalid body are both 422
 * and ask the user for opposite things, and a refusal names every reason it has
 * so the interface can explain them all at once.
 */
export class CategoryRequestError extends ProblemError {
  readonly kind: CategoryErrorKind;
  readonly blockers: CategoryImpactBlocker[];

  constructor(result: FailedResult) {
    super(result, 'Category');
    const kind = classifyProblem(this.status, this.type, PROBLEM_KINDS);
    // A stale version carries no dedicated message here: it asks for the same
    // reload as any other concurrent change.
    this.kind = kind === 'stale' ? 'conflict' : kind;
    this.blockers = readBlockers(this.problem as Problem | CategoryOperationProblem | undefined);
  }
}

const PROBLEM_KINDS: Record<string, CategoryErrorKind> = {
  [OPERATION_REFUSED]: 'refused',
  '/problems/period-closed': 'periodClosed',
};

export function categoryRequestError(result: FailedResult): CategoryRequestError {
  return new CategoryRequestError(result);
}

export function categoryErrorKind(error: unknown, isError: boolean): CategoryErrorKind | null {
  if (error instanceof CategoryRequestError) {
    return error.kind;
  }

  return isError ? 'network' : null;
}

export function categoryErrorBlockers(error: unknown): CategoryImpactBlocker[] {
  return error instanceof CategoryRequestError ? error.blockers : [];
}

function readBlockers(
  problem: Problem | CategoryOperationProblem | undefined,
): CategoryImpactBlocker[] {
  return problem !== undefined && 'blockers' in problem ? problem.blockers : [];
}
