/** What every generated SDK call resolves to, as far as failures are concerned. */
export interface FailedResult {
  error?: unknown;
  response?: Response;
}

type ApiResult<T> = FailedResult & { data?: T };

/** The RFC 9457 members the screens read; a feature narrows `problem` to its own extensions. */
export interface ProblemBody {
  type?: string;
  code?: string;
  field?: string;
  [member: string]: unknown;
}

/** A refused request, read the same way for every module. */
export class ProblemError extends Error {
  /** 0 when no response came back. */
  readonly status: number;
  readonly type?: string;
  readonly code?: string;
  readonly field?: string;
  readonly problem: ProblemBody | undefined;

  constructor(result: FailedResult, subject = 'API') {
    const status = result.response?.status ?? 0;
    super(`${subject} request failed with status ${status}.`);
    this.status = status;
    // A body-less 500 or a proxy page leaves a string or nothing in `error`.
    this.problem =
      typeof result.error === 'object' && result.error !== null
        ? (result.error as ProblemBody)
        : undefined;
    this.type = this.problem?.type;
    this.code = this.problem?.code;
    this.field = this.problem?.field;
  }
}

/** The factory for a call whose screen has no refusal of its own to explain. */
export function problemError(result: FailedResult): ProblemError {
  return new ProblemError(result);
}

export function isOk<T>(result: ApiResult<T>): result is ApiResult<T> & { data: NonNullable<T> } {
  return result.response?.ok === true && Boolean(result.data);
}

/** The data of a successful read or write; anything else is thrown as the caller's error. */
export function unwrap<T>(
  result: ApiResult<T>,
  toError: (result: FailedResult) => Error,
): NonNullable<T> {
  if (!isOk(result)) throw toError(result);

  return result.data;
}

/** `unwrap` for a response with no content. */
export function assertOk(result: FailedResult, toError: (result: FailedResult) => Error): void {
  if (!result.response?.ok) throw toError(result);
}
