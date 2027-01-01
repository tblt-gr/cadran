import { type FailedResult, ProblemError } from '@/lib/apiRequest';
import type { Problem } from '@cadran/api-client';

import { classifyProblem } from '@/lib/apiProblem';

export type AccountErrorKind =
  | 'archived'
  | 'closingBeforeMovement'
  | 'conflict'
  | 'insufficientBalance'
  | 'invalid'
  | 'network'
  | 'stale'
  | 'unauthorized';

/**
 * A refused account request, classified by its RFC 9457 problem type rather
 * than by its status alone: a taken label and a stale version are both 409 and
 * ask the user for opposite things.
 */
export class AccountRequestError extends ProblemError {
  readonly kind: AccountErrorKind;
  /** For an insufficient balance: the first day the account would be negative (ISO 8601). */
  readonly firstNegativeOn: string | undefined;
  /** For a closing date set too early: the day of the last movement of the account (ISO 8601). */
  readonly lastMovementOn: string | undefined;

  constructor(result: FailedResult) {
    super(result, 'Account');
    this.kind = classifyProblem(this.status, this.type, PROBLEM_KINDS);
    const problem = this.problem as
      (Problem & { firstNegativeOn?: string; lastMovementOn?: string }) | undefined;
    this.firstNegativeOn = problem?.firstNegativeOn;
    this.lastMovementOn = problem?.lastMovementOn;
  }
}

const PROBLEM_KINDS: Record<string, AccountErrorKind> = {
  '/problems/stale-account-order': 'stale',
  '/problems/account-label-taken': 'conflict',
  '/problems/account-archived': 'archived',
  '/problems/account-closing-before-movement': 'closingBeforeMovement',
  // A standing override already covering these dates, or one withdrawn
  // between the read and the write: both ask the caller to reload the
  // account's claims and reapply, not to correct a field.
  '/problems/account-rule-override-conflict': 'conflict',
  '/problems/account-balance-conflict': 'conflict',
  '/problems/account-balance-insufficient': 'insufficientBalance',
};

export function accountRequestError(result: FailedResult): AccountRequestError {
  return new AccountRequestError(result);
}

export function accountErrorKind(error: unknown, isError: boolean): AccountErrorKind | null {
  if (error instanceof AccountRequestError) {
    return error.kind;
  }

  return isError ? 'network' : null;
}

/** The day a refusal names: the first one below zero, or the last movement a closing date ignores. */
export function accountErrorDay(error: unknown): string | null {
  return error instanceof AccountRequestError
    ? (error.firstNegativeOn ?? error.lastMovementOn ?? null)
    : null;
}
