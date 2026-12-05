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

/** The message of a refused save: changed elsewhere twice, or not saved at all. */
export function interfaceSaveFailureKey(error: unknown) {
  return error instanceof InterfacePreferencesError &&
    (error.kind === 'stale' || error.kind === 'conflict')
    ? ('settings.interface.stale' as const)
    : ('settings.interface.saveError' as const);
}
