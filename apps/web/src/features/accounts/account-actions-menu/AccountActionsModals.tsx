import type { Account, CreateAccountRequest, UpdateAccountRequest } from '@cadran/api-client';
import type { UseMutationResult } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal/Modal';
import { AccountEditor } from '@/features/accounts/account-editor/AccountEditor';
import { AccountWizard } from '@/features/accounts/account-wizard/AccountWizard';
import { ArchiveAccountDialog } from '@/features/accounts/archive-account-dialog/ArchiveAccountDialog';
import { RecordBalanceModal } from '@/features/accounts/record-balance-modal/RecordBalanceModal';
import { accountErrorDay, accountErrorKind } from '@/features/accounts/accountError';

type Editor = Account | 'create' | null;

/**
 * The create/edit, record-balance and archive modals of one account, shared by the accounts
 * list and the header menu of the account and portfolio pages.
 */
export function AccountActionsModals({
  archive,
  archiving,
  closeArchive,
  closeEditor,
  closeRecording,
  editor,
  onRecorded,
  recording,
  save,
}: {
  archive: UseMutationResult<unknown, unknown, Account, unknown>;
  archiving: Account | null;
  closeArchive: () => void;
  closeEditor: () => void;
  closeRecording: () => void;
  editor: Editor;
  onRecorded: () => void;
  recording: Account | null;
  save: UseMutationResult<unknown, unknown, CreateAccountRequest | UpdateAccountRequest, unknown>;
}) {
  const { t } = useTranslation();

  return (
    <>
      {editor ? (
        <Modal
          intent={editor === 'create' ? 'create' : 'edit'}
          close={closeEditor}

          title={t(editor === 'create' ? 'accounts.form.createTitle' : 'accounts.form.editTitle')}
        >
          {editor === 'create' ? (
            <AccountWizard
              onCancel={closeEditor}
              onCreate={(body) => save.mutate(body)}
              pending={save.isPending}
              submitError={accountErrorKind(save.error, save.isError)}
            />
          ) : (
            <AccountEditor
              account={editor}
              key={editor.id}
              onCancel={closeEditor}
              onSubmit={(body) => save.mutate(body)}
              pending={save.isPending}
              submitError={accountErrorKind(save.error, save.isError)}
              submitErrorDay={accountErrorDay(save.error)}
            />
          )}
        </Modal>
      ) : null}

      {recording ? (
        <RecordBalanceModal
          account={recording}
          close={closeRecording}
          key={recording.id}
          onRecorded={onRecorded}
        />
      ) : null}

      {archiving ? (
        <Modal
          intent="archive"
          close={closeArchive}

          title={t('accounts.archive.title')}
        >
          <ArchiveAccountDialog
            account={archiving}
            onCancel={closeArchive}
            onConfirm={() => archive.mutate(archiving)}
            pending={archive.isPending}
            submitError={accountErrorKind(archive.error, archive.isError)}
          />
        </Modal>
      ) : null}
    </>
  );
}
