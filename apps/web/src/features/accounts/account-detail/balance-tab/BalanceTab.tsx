import type { Account, AccountBalanceSnapshot } from '@cadran/api-client';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BalanceDayList } from '@/features/accounts/balance-day-list/BalanceDayList';
import { useArrivalAction } from '@/features/accounts/account-actions-menu/useArrivalAction';
import { OperationsState } from '@/features/portfolio/portfolio-account/operations/OperationsState';
import { useBalanceSnapshots } from '@/features/accounts/record-balance-form/balance-snapshots/useBalanceSnapshots';
import { useBalanceWithdrawal } from '@/features/accounts/record-balance-form/balance-snapshots/useBalanceWithdrawal';
import { RecordBalanceModal } from '@/features/accounts/record-balance-modal/RecordBalanceModal';
import { InsufficientBalanceMessage } from '@/features/transactions/insufficient-balance/InsufficientBalanceMessage';
import styles from './BalanceTab.module.css';

type Dialog = { correcting?: AccountBalanceSnapshot; asOf?: string } | null;

/**
 * The Solde tab of a balance-valued account: its recorded balances, newest first, withdrawn ones
 * only on request, with the correct and withdraw actions. Reads the existing balances endpoints and
 * adds no figure.
 */
export function BalanceTab({
  account,
  showWithdrawn,
}: {
  account: Account;
  showWithdrawn: boolean;
}) {
  const { t } = useTranslation();
  const snapshots = useBalanceSnapshots(account.id);
  const [dialog, setDialog] = useState<Dialog>(null);
  const items = snapshots.data?.items ?? null;
  const total = snapshots.data?.total ?? 0;
  const shown = useMemo(
    () => (showWithdrawn ? items : (items?.filter((snapshot) => snapshot.active) ?? null)),
    [items, showWithdrawn],
  );
  const withdrawal = useBalanceWithdrawal(account.id, items);
  // A closed account is frozen: the page header says so and how to reopen it.
  const recordable = account.status === 'ACTIVE' && account.editable;
  // The closure modal links here to record the statement balance of a month end.
  useArrivalAction(
    'record-balance',
    true,
    ({ asOf }) => {
      if (recordable) setDialog(asOf ? { asOf } : {});
    },
    { consumesAsOf: true },
  );
  return (
    <div className={styles.tab}>
      {!account.editable ? (
        <p className={styles.notice}>{t('accounts.balanceTab.recordUnavailable')}</p>
      ) : null}
      {withdrawal.error ? (
        <p className={styles.alert} role="alert">
          {withdrawal.error === 'insufficientBalance' ? (
            <InsufficientBalanceMessage date={withdrawal.errorDay} write="withdrawal" />
          ) : (
            t(`accounts.balances.errors.${withdrawal.error}`)
          )}
        </p>
      ) : null}
      {withdrawal.confirmingId !== null ? (
        <p className={styles.notice} id={withdrawal.hintId}>
          {t('accounts.balanceTab.confirmHint')}
        </p>
      ) : null}
      {snapshots.isPending ? (
        <BalanceDayList
          items={null}
          label={t('accounts.balanceTab.caption')}
          loadingLabel={t('accounts.balanceTab.loading')}
        />
      ) : snapshots.isError ? (
        <OperationsState error title={t('accounts.balanceTab.errorTitle')}>
          <p>{t('accounts.snapshots.error')}</p>
          <button
            className="secondary-action"
            onClick={() => void snapshots.refetch()}
            type="button"
          >
            {t('foundation.retry')}
          </button>
        </OperationsState>
      ) : items!.length === 0 ? (
        <OperationsState title={t('accounts.balanceTab.emptyTitle')}>
          <p>{t('accounts.balanceTab.emptyDescription')}</p>
        </OperationsState>
      ) : (
        <>
          {shown!.length === 0 ? (
            <OperationsState title={t('accounts.balanceTab.noActiveTitle')}>
              <p>{t('accounts.balanceTab.noActiveDescription')}</p>
            </OperationsState>
          ) : (
            <BalanceDayList
              items={shown}
              label={t('accounts.balanceTab.caption')}
              loadingLabel={t('accounts.balanceTab.loading')}
              locked={!recordable}
              onEdit={(snapshot) => setDialog({ correcting: snapshot })}
              withdrawal={withdrawal}
            />
          )}
          {total > items!.length ? (
            <p className={styles.notice}>
              {t('accounts.snapshots.truncated', { shown: items!.length, total })}
            </p>
          ) : null}
        </>
      )}
      {dialog ? (
        <RecordBalanceModal
          account={account}
          close={() => setDialog(null)}
          correcting={dialog.correcting}
          initialAsOf={dialog.asOf}
        />
      ) : null}
    </div>
  );
}
