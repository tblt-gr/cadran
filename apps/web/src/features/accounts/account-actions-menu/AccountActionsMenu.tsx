import type { Account } from '@cadran/api-client';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionMenu } from '@/components/ui/action-menu/ActionMenu';
import { Toast } from '@/components/ui/toast/Toast';
import { AccountActionsModals } from './AccountActionsModals';
import { useAccountActionModals } from '@/features/accounts/useAccountActionModals';
import { accountMenuItems } from './accountMenuItems';

/**
 * The single three-dot menu at the end of the shell header of an account or portfolio page.
 * It offers every action valid for the account type (derived from the valuation mode the API
 * returns) and only mirrors the server's refusals: a state that cannot accept the action keeps
 * the item visible and disabled, with the reason in its accessible name. Edit, archive and the
 * balance record reuse the modals of the accounts list. Without an account (loading) only a
 * disabled trigger is rendered.
 */
export function AccountActionsMenu({
  account,
  onAddOperation,
  onAddTransfer,
  onInstruments,
  onReconcile,
  onRecordValuation,
  onTakeover,
  onRules,
  leading,
  showMenu = true,
}: {
  account?: Account;
  onAddOperation?: () => void;
  onAddTransfer?: () => void;
  onInstruments?: () => void;
  onReconcile?: () => void;
  onRecordValuation?: () => void;
  onTakeover?: () => void;
  onRules: () => void;
  /**
   * Buttons shown before the menu. When given, the page owns the balance record: they receive its
   * trigger and the menu no longer lists it.
   */
  leading?: (actions: { recordBalance: () => void }) => ReactNode;
  /** False keeps the dialogs and the leading buttons but draws no three-dot trigger. */
  showMenu?: boolean;
}) {
  const { t } = useTranslation();
  const { toast, setToast, openEditor, openArchive, openRecording, modalProps } =
    useAccountActionModals();

  if (account === undefined) {
    return <ActionMenu disabled items={[]} label={t('accounts.detail.actionsMenu.openPending')} />;
  }

  const items = accountMenuItems({
    account,
    handlers: {
      onAddTransfer,
      onAddOperation,
      onArchive: () => openArchive(account),
      onEdit: () => openEditor(account),
      onInstruments,
      onReconcile,
      onRecordBalance: leading ? undefined : () => openRecording(account),
      onRecordValuation,
      onTakeover,
      onRules,
    },
    t,
  });

  return (
    <>
      {leading?.({ recordBalance: () => openRecording(account) })}
      {showMenu ? (
        <ActionMenu
          items={items}
          label={t('accounts.detail.actionsMenu.open', { label: account.label })}
          triggerVariant="framed"
        />
      ) : null}
      <AccountActionsModals {...modalProps} />
      {toast ? (
        <Toast onDismiss={() => setToast(null)}>{t(`accounts.toasts.${toast}`)}</Toast>
      ) : null}
    </>
  );
}
