import { BUDGET_CONTEXT_PARAMS } from '@/features/budget/budget-navigation/budgetNavigation';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTransactionPages } from './transaction-list/useTransactionPages';
import {
  isImpossibleCombination,
  toListTransactionsQuery,
} from './transaction-filters/filterState';
import { useTransactionFilters } from './transaction-filters/useTransactionFilters';
import {
  listActiveAccounts,
  listReferencedAccounts,
  mergeAccountOptions,
} from './transactionAccounts';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';

/**
 * Filters, cursor paging and the three queries the transactions screen reads from: the
 * active accounts, the filtered page of transactions, and the accounts a loaded page
 * references but which paging alone would not have fetched (an archived or closed one).
 * Isolated from the page's editors and mutations so each can be reasoned about on its own.
 */
export function useTransactionsListing() {
  const {
    filters: searchFilters,
    reset: resetFilters,
    revision: filtersRevision,
    setFilters,
  } = useTransactionFilters(BUDGET_CONTEXT_PARAMS);
  const categorization = searchFilters.categorization === 'NONE' ? 'NONE' : 'ALL';

  function updateFilters(next: typeof searchFilters, mode?: 'push') {
    setFilters(next, mode);
  }

  function resetAllFilters() {
    resetFilters();
  }

  const impossible = isImpossibleCombination(searchFilters);
  const today = useWorkspaceToday();
  const bulkQuery = useMemo(
    () => toListTransactionsQuery(searchFilters, today),
    [searchFilters, today],
  );
  const accounts = useQuery({
    queryKey: ['accounts', { includeArchived: false, includeClosed: false, page: 1 }],
    queryFn: ({ signal }) => listActiveAccounts(signal),
  });

  const listing = useTransactionPages(bulkQuery, impossible);
  const { items } = listing;
  const referencedAccountIds = [...new Set(items.map((transaction) => transaction.accountId))];
  const referencedAccounts = useQuery({
    queryKey: ['transaction-accounts', referencedAccountIds],
    queryFn: ({ signal }) => listReferencedAccounts(referencedAccountIds, signal),
    enabled: referencedAccountIds.length > 0,
  });
  const activeAccountOptions = accounts.data?.items ?? [];
  const accountOptions = mergeAccountOptions(activeAccountOptions, referencedAccounts.data ?? []);
  return {
    ...listing,
    accountOptions,
    accountContextPending: accounts.isPending || (items.length > 0 && referencedAccounts.isPending),
    accountContextFailed: accounts.isError || referencedAccounts.isError,
    retryAccountContext: () => {
      void accounts.refetch();
      if (items.length) void referencedAccounts.refetch();
    },
    accountsPending: accounts.isPending,
    bulkQuery,
    activeAccountOptions,
    categorization,
    filtersRevision,
    impossible,
    items,
    resetAllFilters,
    searchFilters,
    updateFilters,
  };
}
