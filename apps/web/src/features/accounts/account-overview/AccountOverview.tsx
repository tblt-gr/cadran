import { QueryState } from '@/components/ui/query-state/QueryState';
import type { Account } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { AccountRequestError } from '@/features/accounts/accountError';
import { AccountsPageSkeleton } from '@/features/accounts/AccountsPageSkeleton';
import type { GroupingMode } from '@/features/account-groups/grouping-mode/groupingMode';
import { AccountsState } from '@/features/accounts/accounts-state/AccountsState';
import { GroupsCompositionCard } from '@/features/accounts/net-worth-composition/GroupsCompositionCard';
import { NetWorthCompositionCard } from '@/features/accounts/net-worth-composition/NetWorthCompositionCard';
import type { AccountsView } from '@/features/accounts/accounts-view/accountsView';
import { AllAccountsTable } from './AllAccountsTable';
import { AccountGroupTable } from './account-group-table/AccountGroupTable';
import { useAccountOverview } from './useAccountOverview';
import styles from './AccountOverview.module.css';

interface AccountOverviewProps {
  grouping: GroupingMode;
  includeArchived: boolean;
  includeClosed: boolean;
  view: AccountsView;
  onArchive: (account: Account) => void;
  onCreate: () => void;
  onEdit: (account: Account) => void;
  onReconcile: (account: Account) => void;
  onRecordBalance: (account: Account) => void;
  onResetFilters: () => void;
  onRules: (account: Account) => void;
  reordering: boolean;
}

/**
 * The single financial overview: one ordered table per primary group, then the
 * ungrouped section, or every account in one table. Totals and shares come from the server at one valuation
 * date; nothing here sums an amount.
 */
export function AccountOverview({
  grouping,
  includeArchived,
  includeClosed,
  onCreate,
  onResetFilters,
  reordering,
  view,
  ...rowActions
}: AccountOverviewProps) {
  const { t } = useTranslation();
  const overview = useAccountOverview(grouping, includeClosed, includeArchived);

  if (overview.isPending) {
    return <AccountsPageSkeleton status={t('accounts.loading')} />;
  }

  if (overview.isError) {
    const unauthorized =
      overview.error instanceof AccountRequestError && overview.error.kind === 'unauthorized';

    return (
      <AccountsState
        kind={unauthorized ? 'unauthorized' : 'error'}
        onCreate={onCreate}
        onRetry={() => void overview.refetch()}
      />
    );
  }

  const { accountCount, asOf, groups } = overview.data;
  const shown = groups.filter((group) => group.memberCount > 0);

  if (accountCount === 0) {
    return <AccountsState kind="empty" onCreate={onCreate} onRetry={() => undefined} />;
  }

  if (groups.every((group) => group.memberCount === 0)) {
    return (
      <QueryState
        kind="empty"
        title={t('accounts.overview.emptyFilter.title')}
        description={t('accounts.overview.emptyFilter.description')}
        action={
          <button className="secondary-action" onClick={onResetFilters} type="button">
            {t('accounts.overview.emptyFilter.reset')}
          </button>
        }
      />
    );
  }

  return (
    <div className={styles.overview}>
      {view === 'all' ? (
        <AllAccountsTable
          asOf={asOf}
          groups={shown}
          grouping={grouping}
          includeArchived={includeArchived}
          includeClosed={includeClosed}
          {...rowActions}
        />
      ) : (
        shown.map((group) => (
          <AccountGroupTable
            asOf={asOf}
            group={group}
            grouping={grouping}
            includeArchived={includeArchived}
            includeClosed={includeClosed}
            key={group.groupId ?? 'ungrouped'}
            reordering={reordering}
            sole={shown.length === 1}
            {...rowActions}
          />
        ))
      )}
      {view === 'all' ? (
        <NetWorthCompositionCard asOf={asOf} />
      ) : (
        <GroupsCompositionCard asOf={asOf} groups={shown} />
      )}
    </div>
  );
}
