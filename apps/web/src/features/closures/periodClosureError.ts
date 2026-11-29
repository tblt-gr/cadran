import { type FailedResult, ProblemError } from '@/lib/apiRequest';
import { classifyProblem } from '@/lib/apiProblem';

export type PeriodClosureErrorKind =
  'blocked' | 'conflict' | 'forbidden' | 'invalid' | 'network' | 'stale';

/**
 * A refused closure request, classified by its RFC 9457 problem type: a stale
 * version, a blocked closing and an already-closed month are all 409 and ask
 * the user for different things.
 */
export class PeriodClosureRequestError extends ProblemError {
  readonly kind: PeriodClosureErrorKind;

  constructor(result: FailedResult) {
    super(result, 'Period closure');
    this.kind = classify(this.status, this.type);
  }
}

const PROBLEM_KINDS: Record<string, PeriodClosureErrorKind> = {
  '/problems/period-closing-blocked': 'blocked',
  '/problems/period-closure-conflict': 'conflict',
};

/** 401 and 403 both mean the caller may not act on this period: `forbidden`. */
function classify(status: number, problemType: string | undefined): PeriodClosureErrorKind {
  const kind = classifyProblem(status, problemType, PROBLEM_KINDS);

  return kind === 'unauthorized' ? 'forbidden' : kind;
}

export function periodClosureRequestError(result: FailedResult): PeriodClosureRequestError {
  return new PeriodClosureRequestError(result);
}

export function periodClosureErrorKind(error: unknown): PeriodClosureErrorKind {
  return error instanceof PeriodClosureRequestError ? error.kind : 'network';
}
