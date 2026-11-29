import { classifyProblem, type CommonProblemKind } from '@/lib/apiProblem';
import { type FailedResult, ProblemError } from '@/lib/apiRequest';

export class ProductRequestError extends ProblemError {
  readonly kind: CommonProblemKind;

  constructor(result: FailedResult) {
    super(result, 'Product catalogue');
    this.kind = classifyProblem<never>(this.status, undefined, {});
  }
}

export function productRequestError(result: FailedResult) {
  return new ProductRequestError(result);
}
