import { MonthStepper } from '@/features/transactions/month-stepper/MonthStepper';
import { decodeFilters } from '@/features/transactions/transaction-filters/filterState';
import {
  BulkSelectionPen,
  BulkSelectionToolbar,
} from '@/features/transactions/bulk-selection/BulkSelectionToolbar';
import { TransactionFilters } from '@/features/transactions/transaction-filters/TransactionFilters';
import { AccountNavigation } from './AccountNavigation';
import { activeAccountTab } from '@/lib/accountTab';
import { BalanceTabSkeleton } from './balance-tab/BalanceTabSkeleton';
import { SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { AccountDetailActionsSkeleton } from './account-detail-actions/AccountDetailActions';
import { AccountIdentityCardSkeleton } from './account-identity/AccountIdentityCardSkeleton';
import { AccountMovementsSectionSkeleton } from './account-movements-section/AccountMovementsSectionSkeleton';
import type { Account } from '@cadran/api-client';
import { AccountHistoryPanelSkeleton } from './account-history/AccountHistoryPanelSkeleton';
import { valuedByPortfolio } from '@/features/portfolio/portfolioAccountHref';
import styles from './AccountDetailPage.module.css';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';

/** Mirrors AccountDetailPage element for element: only account values are pending. */
export function AccountDetailPageSkeleton({
  status,
  accountId = '',
  account = null,
}: {
  status: string;
  accountId?: string;
  account?: Account | null;
}) {
  const tab = activeAccountTab();
  const today = useWorkspaceToday();
  const filters = decodeFilters(new URLSearchParams(window.location.search), today);

  return (
    <div aria-busy="true" className={styles.page} data-testid="account-detail-skeleton">
      <SkeletonStatus>{status}</SkeletonStatus>
      <AccountNavigation accountId={accountId} tab={tab} />
      <AccountDetailActionsSkeleton tab={tab} />
      {tab === 'operations' ? (
        <TransactionFilters
          accountLocked
          accounts={account === null ? [] : [account]}
          actions={
            <BulkSelectionPen active={false} bulk={null} inline onToggleActive={() => undefined} />
          }
          afterChips={
            <BulkSelectionToolbar
              active={false}
              bulk={null}
              inline
              onToggleActive={() => undefined}
            />
          }
          disabled
          filters={filters}
          onChange={() => undefined}
          onReset={() => undefined}
          revision={0}
        >
          {filters.period === 'month' ? (
            <MonthStepper disabled month={filters.month} onStep={() => undefined} />
          ) : null}
          <AccountMovementsSectionSkeleton />
        </TransactionFilters>
      ) : tab === 'balance' ? (
        <BalanceTabSkeleton />
      ) : (
        <>
          <AccountIdentityCardSkeleton />
          {account === null || !valuedByPortfolio(account) ? (
            <AccountHistoryPanelSkeleton account={account} />
          ) : null}
        </>
      )}
    </div>
  );
}
