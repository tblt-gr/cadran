import { type FailedResult, ProblemError } from '@/lib/apiRequest';
import { classifyProblem } from '@/lib/apiProblem';

export type CategorizationRuleErrorKind =
  'executionLimit' | 'invalid' | 'network' | 'stale' | 'unauthorized';

const PREVIEW_STALE = '/problems/rules.preview_stale';
const EXECUTION_LIMIT = '/problems/rules.execution_limit';

const PROBLEM_KINDS: Record<string, CategorizationRuleErrorKind> = {
  [PREVIEW_STALE]: 'stale',
  [EXECUTION_LIMIT]: 'executionLimit',
};

export class CategorizationRuleRequestError extends ProblemError {
  readonly kind: CategorizationRuleErrorKind;

  constructor(result: FailedResult) {
    super(result, 'Categorization rule');
    const kind = classifyProblem(this.status, this.type, PROBLEM_KINDS);
    // A rule or preview refused as missing is the caller's to correct, and a
    // concurrent write asks for a fresh preview.
    this.kind =
      kind === 'conflict' ? 'stale' : kind === 'network' && this.status === 404 ? 'invalid' : kind;
  }
}

export function categorizationRuleRequestError(
  result: FailedResult,
): CategorizationRuleRequestError {
  return new CategorizationRuleRequestError(result);
}

export function categorizationRuleErrorKind(
  error: unknown,
  isError: boolean,
): CategorizationRuleErrorKind | null {
  return error instanceof CategorizationRuleRequestError ? error.kind : isError ? 'network' : null;
}
