import { type FailedResult, ProblemError } from '@/lib/apiRequest';
import { classifyProblem } from '@/lib/apiProblem';

/**
 * A refused profile request, classified by its RFC 9457 problem type rather
 * than by its status: the three 422 refusals of a password change point at
 * different fields, and only the type tells them apart.
 */
export type ProfileErrorKind =
  | 'commonPassword'
  | 'currentPassword'
  | 'displayName'
  | 'network'
  | 'reused'
  | 'throttled'
  | 'unauthorized'
  | 'weakPassword';

const PROBLEM_KINDS: Record<string, ProfileErrorKind> = {
  '/problems/invalid-current-password': 'currentPassword',
  '/problems/invalid-display-name': 'displayName',
  '/problems/reused-password': 'reused',
  '/problems/weak-password': 'weakPassword',
  '/problems/common-password': 'commonPassword',
};

export class ProfileRequestError extends ProblemError {
  readonly kind: ProfileErrorKind;

  constructor(result: FailedResult) {
    super(result, 'Profile');
    this.kind = classify(this.status, this.type);
  }
}

function classify(status: number, problemType: string | undefined): ProfileErrorKind {
  const kind = classifyProblem(status, problemType, PROBLEM_KINDS);
  if (kind === 'network' && status === 429) {
    return 'throttled';
  }

  // 401 and 403 ask the user for the same thing: sign in again. A CSRF failure
  // lands here too, after withCsrfRetry has already replanted the token once.
  // Any other refusal has no message of its own and asks to retry.
  return kind === 'stale' || kind === 'conflict' || kind === 'invalid' ? 'network' : kind;
}

export function profileRequestError(result: FailedResult): ProfileRequestError {
  return new ProfileRequestError(result);
}

export function profileErrorKind(error: unknown, isError: boolean): ProfileErrorKind | null {
  if (error instanceof ProfileRequestError) {
    return error.kind;
  }

  return isError ? 'network' : null;
}
