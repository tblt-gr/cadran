import { type FailedResult, ProblemError } from '@/lib/apiRequest';
import { classifyProblem } from '@/lib/apiProblem';

export type MetricPolicyErrorKind =
  | 'activation_limit'
  | 'already_active'
  | 'definition_exists'
  | 'invalid'
  | 'network'
  | 'stale'
  | 'unauthorized'
  | 'unknown_version'
  | 'version_limit';

const CODE_KINDS: Record<string, MetricPolicyErrorKind> = {
  activation_limit: 'activation_limit',
  policy_already_active: 'already_active',
  policy_definition_exists: 'definition_exists',
  policy_version_limit: 'version_limit',
  stale_active_policy: 'stale',
  unknown_policy_version: 'unknown_version',
};

/** A refused metric policy request, classified by problem code before status. */
export class MetricPolicyRequestError extends ProblemError {
  readonly kind: MetricPolicyErrorKind;

  constructor(result: FailedResult) {
    super(result, 'Metric policy');
    const kind = classifyProblem(this.status, this.code, CODE_KINDS);
    // A concurrent write has no message of its own here: retry.
    this.kind = kind === 'conflict' ? 'network' : kind;
  }
}

export function metricPolicyRequestError(result: FailedResult) {
  return new MetricPolicyRequestError(result);
}

export function metricPolicyErrorKind(error: unknown): MetricPolicyErrorKind | null {
  if (error === null || error === undefined) return null;
  return error instanceof MetricPolicyRequestError ? error.kind : 'network';
}
