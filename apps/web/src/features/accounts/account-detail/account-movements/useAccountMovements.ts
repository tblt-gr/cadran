import { useMemo } from 'react';
import {
  isImpossibleCombination,
  toListTransactionsQuery,
  type TransactionFilterState,
} from '@/features/transactions/transaction-filters/filterState';
import { useTransactionPages } from '@/features/transactions/transaction-list/useTransactionPages';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';

/** Account scope is fixed independently of the user's filter choices. */
export function useAccountMovements(accountId: string, selection: TransactionFilterState) {
  const impossible = isImpossibleCombination(selection);
  const today = useWorkspaceToday();
  const bulkQuery = useMemo(
    () => ({
      ...toListTransactionsQuery({ ...selection, accountId: [] }, today),
      accountId: [accountId],
    }),
    [accountId, selection, today],
  );
  return { ...useTransactionPages(bulkQuery, impossible, true), bulkQuery, impossible };
}
