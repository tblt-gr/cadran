import type { Account } from '@cadran/api-client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGroupingMode } from '@/features/account-groups/grouping-mode/useGroupingMode';
import { useAccountsView } from './accounts-view/accountsView';
import { AccountsViewBar } from './accounts-view-bar/AccountsViewBar';
import { Icon } from '@/components/ui/icon/Icon';
import { Toast } from '@/components/ui/toast/Toast';
import { AccountsPageModals } from './accounts-page-modals/AccountsPageModals';
import { AccountsTabs } from './accounts-tabs/AccountsTabs';
import { AccountsPageActions } from './accounts-page-actions/AccountsPageActions';
import { AccountOverview } from './account-overview/AccountOverview';
import { useLiveAccount } from './useLiveAccount';
import { useAccountActionModals } from './useAccountActionModals';
import styles from './AccountsPage.module.css';

export function AccountsPage() {
  const { t } = useTranslation();
  const [includeClosed, setIncludeClosed] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [grouping, setGrouping] = useGroupingMode('cadran.accounts.grouping', 'PARENT');
  const [view, setView] = useAccountsView();
  const [inspecting, setInspecting] = useState<Account | null>(null);
  const [reconciling, setReconciling] = useState<Account | null>(null);
  const modals = useAccountActionModals();
  const { toast, setToast, openEditor, openArchive, openRecording } = modals;

  function openReconciling(account: Account) {
    setToast(null);
    setReconciling(account);
  }

  // The modal must read the live row: a stale version would fail every retry.
  const reconcilingLive = useLiveAccount(reconciling);
  // Withdrawing a snapshot from the modal changes the version the form must present.
  const recordingLive = useLiveAccount(modals.recording);

  return (
    <div className={styles.page}>
      <AccountsTabs path="/accounts" />
      <AccountsPageActions
        includeArchived={includeArchived}
        includeClosed={includeClosed}
        onCreate={() => openEditor('create')}
        onIncludeArchivedChange={setIncludeArchived}
        onIncludeClosedChange={setIncludeClosed}
      />

      {toast ? (
        <Toast onDismiss={() => setToast(null)}>{t(`accounts.toasts.${toast}`)}</Toast>
      ) : null}

      <AccountsPageModals
        actions={{ ...modals.modalProps, recording: recordingLive }}
        inspecting={inspecting}
        onOverrideRecorded={() => setToast('claimed')}
        onOverrideWithdrawn={() => setToast('withdrawn')}
        onReconciled={() => {
          setReconciling(null);
          setToast('reconciled');
        }}
        reconciling={reconciling}
        reconcilingLive={reconcilingLive}
        setInspecting={setInspecting}
        setReconciling={setReconciling}
      />

      {reordering ? (
        <p className={styles.reorderHint} role="status">
          <Icon name="reorder" />
          {t('accounts.reorder.hint')}
        </p>
      ) : null}

      <AccountsViewBar
        grouping={grouping}
        onGroupingChange={setGrouping}
        onToggleReordering={() => setReordering((current) => !current)}
        onViewChange={setView}
        reordering={reordering}
        view={view}
      />

      <AccountOverview
        grouping={grouping}
        includeArchived={includeArchived}
        includeClosed={includeClosed}
        onArchive={openArchive}
        onCreate={() => openEditor('create')}
        onEdit={openEditor}
        onReconcile={openReconciling}
        onRecordBalance={openRecording}
        onResetFilters={() => {
          setIncludeClosed(false);
          setIncludeArchived(false);
        }}
        onRules={setInspecting}
        reordering={reordering}
        view={view}
      />
    </div>
  );
}
