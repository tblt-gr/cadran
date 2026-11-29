import { type FailedResult, ProblemError } from '@/lib/apiRequest';
import type { Problem } from '@cadran/api-client';

import { classifyProblem } from '@/lib/apiProblem';

export type TransactionErrorKind =
  | 'conflict'
  | 'insufficientBalance'
  | 'invalid'
  | 'network'
  | 'periodClosed'
  | 'portfolioOperationsRequired'
  | 'stale'
  | 'staleCursor'
  | 'unauthorized';

/**
 * A refused transaction request, classified by its RFC 9457 problem type
 * rather than by status alone: a stale version and a terminal-state conflict
 * are both 409 and ask the user for opposite things.
 */
export class TransactionRequestError extends ProblemError {
  readonly kind: TransactionErrorKind;
  /** The server's own translated explanation, when the response carried one. */
  readonly detail: string | undefined;
  /** For an insufficient balance: the request input to flag, and the first day the balance would be negative. */
  declare readonly field: 'amount' | 'sourceAmount' | undefined;
  readonly firstNegativeOn: string | undefined;

  constructor(result: FailedResult) {
    super(result, 'Transaction');
    const problem = this.problem as (Problem & Partial<BalanceExtension>) | undefined;
    this.kind = classifyProblem(this.status, this.type, PROBLEM_KINDS);
    this.detail = problem?.detail;
    this.firstNegativeOn = problem?.firstNegativeOn;
  }
}

interface BalanceExtension {
  field: 'amount' | 'sourceAmount';
  firstNegativeOn: string;
}

const PROBLEM_KINDS: Record<string, TransactionErrorKind> = {
  '/problems/account-balance-insufficient': 'insufficientBalance',
  '/problems/period-closed': 'periodClosed',
  '/problems/portfolio-account-requires-operations': 'portfolioOperationsRequired',
  '/problems/transaction-conflict': 'conflict',
  '/problems/transactions.cursor_stale': 'staleCursor',
};

export function transactionRequestError(result: FailedResult): TransactionRequestError {
  return new TransactionRequestError(result);
}

export function transactionErrorKind(
  error: unknown,
  isError: boolean,
): TransactionErrorKind | null {
  if (error instanceof TransactionRequestError) {
    return error.kind;
  }

  return isError ? 'network' : null;
}

/** The server's own explanation, when the error carried one - e.g. a refund's exact remaining balance. */
export function transactionErrorDetail(error: unknown): string | null {
  return error instanceof TransactionRequestError ? (error.detail ?? null) : null;
}

/** The first day an insufficient-balance refusal puts the account below zero (ISO 8601), when the error carried it. */
export function transactionErrorDay(error: unknown): string | null {
  return error instanceof TransactionRequestError ? (error.firstNegativeOn ?? null) : null;
}
