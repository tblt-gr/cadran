import type { Account } from '@cadran/api-client';
import type { ComponentProps } from 'react';
import { AccountActionsModals } from '@/features/accounts/account-actions-menu/AccountActionsModals';
import { AccountRulesModals } from '@/features/accounts/account-rules/AccountRulesModals';
import { AccountReconciliationModal } from '@/features/accounts/reconciliation-panel/AccountReconciliationModal';

/**
 * The five editors AccountsPage can open on a row: create/edit, rule
 * overrides, record a balance, reconcile and archive. Grouped in one
 * component because they are mutually exclusive per row and share nothing but
 * the page's account list; each still owns its own modal and form.
 */
export function AccountsPageModals({
  actions,
  inspecting,
  onOverrideRecorded,
  onOverrideWithdrawn,
  onReconciled,
  reconciling,
  reconcilingLive,
  setInspecting,
  setReconciling,
}: {
  actions: ComponentProps<typeof AccountActionsModals>;
  inspecting: Account | null;
  onOverrideRecorded: () => void;
  onOverrideWithdrawn: () => void;
  onReconciled: () => void;
  reconciling: Account | null;
  reconcilingLive: Account | null;
  setInspecting: (account: Account | null) => void;
  setReconciling: (account: Account | null) => void;
}) {
  return (
    <>
      <AccountActionsModals {...actions} />

      {inspecting ? (
        <AccountRulesModals
          account={inspecting}
          close={() => setInspecting(null)}
          key={inspecting.id}
          onOverrideRecorded={onOverrideRecorded}
          onOverrideWithdrawn={onOverrideWithdrawn}
        />
      ) : null}

      {reconciling ? (
        <AccountReconciliationModal
          account={reconcilingLive ?? reconciling}
          close={() => setReconciling(null)}
          key={reconciling.id}
          onReconciled={onReconciled}
        />
      ) : null}
    </>
  );
}
