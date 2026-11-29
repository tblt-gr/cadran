import { type FailedResult, ProblemError } from '@/lib/apiRequest';
import type { AccountGroupInputProblem } from '@cadran/api-client';

import { classifyProblem } from '@/lib/apiProblem';

export type GroupErrorKind =
  'color' | 'conflict' | 'invalid' | 'network' | 'stale' | 'staleOrder' | 'unauthorized';

/**
 * A refused group request, classified by its RFC 9457 problem type rather
 * than by its status alone: a taken sibling label and a stale version are
 * both 409 and ask the user for opposite things.
 */
export class GroupRequestError extends ProblemError {
  readonly kind: GroupErrorKind;
  /** A conflict too, but renaming the group would not help: the workspace is full. */
  readonly limitReached: boolean;

  constructor(result: FailedResult) {
    super(result, 'Account group');
    const invalidColor =
      (this.problem as AccountGroupInputProblem | undefined)?.errors?.some(
        (error) => error.field === 'color' || error.field === 'colorMode',
      ) ?? false;
    this.limitReached = this.type === LIMIT_REACHED;
    this.kind = invalidColor ? 'color' : classifyProblem(this.status, this.type, PROBLEM_KINDS);
  }
}

const LIMIT_REACHED = '/problems/account-group-limit-reached';

const PROBLEM_KINDS: Record<string, GroupErrorKind> = {
  [LIMIT_REACHED]: 'conflict',
  '/problems/stale-account-group-order': 'staleOrder',
  '/problems/account-group-label-taken': 'conflict',
};

export function groupErrorKind(error: unknown, isError: boolean): GroupErrorKind | null {
  if (error instanceof GroupRequestError) {
    return error.kind;
  }

  return isError ? 'network' : null;
}

export function groupRequestError(result: FailedResult): GroupRequestError {
  return new GroupRequestError(result);
}
