import type { TransactionNature, TransactionSource, TransactionState } from '@cadran/api-client';

export const STATES: TransactionState[] = ['PENDING', 'BOOKED', 'VOIDED', 'REJECTED'];
export const NATURES: TransactionNature[] = [
  'INCOME',
  'EXPENSE',
  'TRANSFER',
  'REFUND',
  'FEE',
  'ADJUSTMENT',
];
export const SOURCES: TransactionSource[] = ['MANUAL', 'IMPORT', 'PROVIDER'];
