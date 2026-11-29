import { type FailedResult, ProblemError } from '@/lib/apiRequest';
import { classifyProblem } from '@/lib/apiProblem';

export type NetWorthErrorKind = 'error' | 'unauthorized';

/**
 * A refused net-worth read. A caller attached to no workspace is told so
 * plainly instead of seeing the generic outage copy.
 */
class NetWorthRequestError extends ProblemError {
  readonly kind: NetWorthErrorKind;

  constructor(result: FailedResult) {
    super(result, 'Net worth');
    this.kind =
      classifyProblem<never>(this.status, undefined, {}) === 'unauthorized'
        ? 'unauthorized'
        : 'error';
  }
}

export function netWorthRequestError(result: FailedResult): Error {
  return new NetWorthRequestError(result);
}

export function netWorthErrorKind(error: unknown, isError: boolean): NetWorthErrorKind | null {
  if (error instanceof NetWorthRequestError) {
    return error.kind;
  }

  return isError ? 'error' : null;
}
