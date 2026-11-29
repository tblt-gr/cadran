import { classifyProblem, type CommonProblemKind } from '@/lib/apiProblem';
import { type FailedResult, ProblemError } from '@/lib/apiRequest';

export class InterfacePreferencesError extends ProblemError {
  readonly kind: CommonProblemKind;

  constructor(result: FailedResult) {
    super(result, 'Interface preferences');
    this.kind = classifyProblem<never>(this.status, this.type, {});
  }
}

export function interfacePreferencesError(result: FailedResult): InterfacePreferencesError {
  return new InterfacePreferencesError(result);
}
