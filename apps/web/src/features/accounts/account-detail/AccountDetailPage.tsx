import { QueryState } from '@/components/ui/query-state/QueryState';
import { PlaceholderPage } from '@/features/not-found/PlaceholderPage';
import { useAccountHeader } from '@/features/accounts/account-header/useAccountHeader';
import { AccountNavigation } from './AccountNavigation';
import { activeAccountTab } from '@/lib/accountTab';
import type { Account } from '@cadran/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccountDetailPageSkeleton } from './AccountDetailPageSkeleton';
import { Toast } from '@/components/ui/toast/Toast';
import { AccountRequestError } from '@/features/accounts/accountError';
import { AccountRulesModals } from '@/features/accounts/account-rules/AccountRulesModals';
import { AccountReconciliationModal } from '@/features/accounts/reconciliation-panel/AccountReconciliationModal';
import { portfolioAccountHref, valuedByPortfolio } from '@/features/portfolio/portfolioAccountHref';
import { useArrivalAction } from '@/features/accounts/account-actions-menu/useArrivalAction';
import { AccountDetailActions } from './account-detail-actions/AccountDetailActions';
import { AccountIdentityCard } from './account-identity/AccountIdentityCard';
import { AccountLedger, type LedgerEditor } from './account-ledger/AccountLedger';
import { BalanceTab } from './balance-tab/BalanceTab';
import { AccountHistoryPanel } from './account-history/AccountHistoryPanel';
import { useAccountDetail } from './useAccountDetail';
import styles from './AccountDetailPage.module.css';
import { useBreadcrumbAccount } from '@/components/layout/breadcrumb/BreadcrumbContext';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';

type Saved = 'transactionSaved' | 'transferSaved' | 'claimed' | 'withdrawn' | 'reconciled' | null;

interface AccountDetailPageProps {
  accountId: string;
}

/**
 * The generic detail page of one account: identity, dated value, applicable
 * rules and its own movements, with creation of a prefilled transaction or
 * transfer. Every read here is scoped to this one account, and every write
 * either targets it directly or is refused with the reason the shared forms
 * already carry (a closed period, a stale version). An account valued by its
 * portfolio redirects to the account tab of its portfolio page, which shows the
 * same identity, rules and movements next to its operations.
 */
export function AccountDetailPage({ accountId }: AccountDetailPageProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const today = useWorkspaceToday();
  const [tab, setTab] = useState(() => activeAccountTab());
  useEffect(() => {
    const update = () => setTab(activeAccountTab());
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);
  const [editor, setEditor] = useState<LedgerEditor>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const [saved, setSaved] = useState<Saved>(null);
  // The account whose withdrawn balances are revealed: another account starts hidden again.
  const [withdrawnShownFor, setWithdrawnShownFor] = useState<string | null>(null);
  const showWithdrawn = withdrawnShownFor === accountId;

  const account = useAccountDetail(accountId);
  useAccountHeader(`/accounts/${accountId}`, account.isError ? undefined : account.data);
  useBreadcrumbAccount(
    `/accounts/${accountId}`,
    !account.isError && account.data?.id === accountId ? account.data.label : null,
    account.isPending,
  );
  const redirect =
    account.data?.id === accountId && valuedByPortfolio(account.data)
      ? portfolioAccountHref(accountId, new URLSearchParams(window.location.search).get('month'))
      : null;

  useEffect(() => {
    if (redirect === null) return;
    window.history.replaceState(window.history.state, '', redirect);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, [redirect]);

  function openEditor(next: LedgerEditor) {
    setSaved(null);
    setEditor(next);
  }

  const arrived = account.data?.id === accountId && redirect === null;
  useArrivalAction('transaction', arrived, () => {
    if (account.data?.status === 'ACTIVE' && account.data.editable) openEditor('transaction');
  });
  useArrivalAction(
    'reconcile',
    arrived,
    () => {
      if (account.data?.status === 'ACTIVE' && account.data.editable) setReconciling(true);
    },
    { consumesAsOf: true },
  );
  useArrivalAction('transfer', arrived, () => {
    if (account.data?.status === 'ACTIVE' && account.data.editable) openEditor('transfer');
  });

  if (account.isPending || redirect !== null) {
    return (
      <AccountDetailPageSkeleton
        accountId={accountId}
        account={account.data?.id === accountId ? account.data : null}
        status={t('accounts.detail.loading')}
      />
    );
  }

  const failure = account.error instanceof AccountRequestError ? account.error : null;
  const accessDenied =
    failure !== null && (failure.kind === 'unauthorized' || failure.status === 404);

  if (!account.data || (account.isError && accessDenied)) {
    if (failure?.status === 404 || failure?.status === 403) return <PlaceholderPage />;
    const key = failure?.kind === 'unauthorized' ? 'unauthorized' : 'error';

    return (
      <QueryState
        kind={key}
        title={t(`accounts.detail.${key}.title`)}
        description={t(`accounts.detail.${key}.description`)}
        onRetry={() => void account.refetch()}
      />
    );
  }

  const current: Account = account.data;
  const operations = tab === 'operations';
  const creatable = current.status === 'ACTIVE' && !account.isError;

  return (
    <div className={styles.page}>
      <AccountNavigation accountId={accountId} tab={tab} />
      {account.isError && editor !== 'transfer' ? (
        <div className={styles.notice} role="alert">
          <p>{t('accounts.detail.refreshError')}</p>
          <button className="secondary-action" onClick={() => void account.refetch()} type="button">
            {t('foundation.retry')}
          </button>
        </div>
      ) : null}
      <AccountDetailActions
        account={current}
        tab={tab}
        creatable={creatable}
        onAddTransaction={() => openEditor('transaction')}
        onAddTransfer={() => openEditor('transfer')}
        onOpenRules={() => setRulesOpen(true)}
        onReconcile={() => setReconciling(true)}
        showWithdrawn={showWithdrawn}
        onToggleWithdrawn={() => setWithdrawnShownFor(showWithdrawn ? null : accountId)}
      />

      {!creatable && current.status !== 'ACTIVE' ? (
        <p className={styles.notice} role="status">
          {t(`accounts.detail.actions.unavailable.${current.status}`)}
        </p>
      ) : null}

      {saved ? (
        <Toast onDismiss={() => setSaved(null)}>{t(`accounts.detail.toasts.${saved}`)}</Toast>
      ) : null}

      {tab === 'account' ? <AccountIdentityCard account={current} /> : null}
      {tab === 'account' && !valuedByPortfolio(current) ? (
        <AccountHistoryPanel account={current} today={today} />
      ) : null}

      {tab === 'balance' ? <BalanceTab account={current} showWithdrawn={showWithdrawn} /> : null}

      {rulesOpen ? (
        <AccountRulesModals
          account={current}
          close={() => setRulesOpen(false)}
          onOverrideRecorded={() => setSaved('claimed')}
          onOverrideWithdrawn={() => setSaved('withdrawn')}
        />
      ) : null}

      {reconciling ? (
        <AccountReconciliationModal
          account={current}
          close={() => setReconciling(false)}
          onReconciled={async () => {
            setReconciling(false);
            setSaved('reconciled');
            await queryClient.invalidateQueries({ queryKey: ['account', accountId] });
          }}
        />
      ) : null}

      {operations || editor ? (
        <AccountLedger
          showMovements={operations}
          account={current}
          creatable={creatable}
          editor={editor}
          onEditorChange={setEditor}
          onSaved={setSaved}
          refreshError={
            account.isError
              ? { message: t('accounts.detail.refreshError'), retry: () => void account.refetch() }
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
