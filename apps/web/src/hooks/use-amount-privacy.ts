import { useSyncExternalStore } from 'react';
import { areAmountsHidden, subscribeAmountPrivacy } from '@/lib/amountPrivacy';

/** Whether amounts are hidden; the caller renders again, without remounting, when that changes. */
export function useAmountPrivacy(): boolean {
  return useSyncExternalStore(subscribeAmountPrivacy, areAmountsHidden);
}
