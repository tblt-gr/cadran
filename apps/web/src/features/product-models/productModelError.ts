import { type FailedResult, ProblemError } from '@/lib/apiRequest';
import { classifyProblem } from '@/lib/apiProblem';

export type ProductModelErrorKind =
  'archived' | 'conflict' | 'invalid' | 'network' | 'stale' | 'unauthorized';

/**
 * A refused product-model request, classified by its RFC 9457 problem type
 * rather than by status alone: a taken name and a stale version are both 409
 * and ask the user for opposite things - pick another name, or reload and
 * reapply.
 */
export class ProductModelRequestError extends ProblemError {
  readonly kind: ProductModelErrorKind;

  constructor(result: FailedResult) {
    super(result, 'Product model');
    this.kind = classifyProblem(this.status, this.type, PROBLEM_KINDS);
  }
}

const PROBLEM_KINDS: Record<string, ProductModelErrorKind> = {
  '/problems/product-model-name-taken': 'conflict',
  '/problems/product-model-archived': 'archived',
};

export function productModelRequestError(result: FailedResult): ProductModelRequestError {
  return new ProductModelRequestError(result);
}

export function productModelErrorKind(
  error: unknown,
  isError: boolean,
): ProductModelErrorKind | null {
  if (error instanceof ProductModelRequestError) {
    return error.kind;
  }

  return isError ? 'network' : null;
}
