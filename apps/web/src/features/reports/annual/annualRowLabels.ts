import type { AnnualMonthState } from '@cadran/api-client';

export function isEmptyState(state: AnnualMonthState): boolean {
  return state === 'FUTURE' || state === 'NO_DATA';
}
