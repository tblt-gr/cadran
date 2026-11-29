import type { Account } from '@cadran/api-client';
import { useState } from 'react';
import { useAccountsPageMutations } from './useAccountsPageMutations';

type Editor = Account | 'create' | null;

export type AccountToast =
  'saved' | 'claimed' | 'withdrawn' | 'recorded' | 'archived' | 'reconciled';

/**
 * The create/edit, archive and balance-record dialogs of accounts and the one toast they report
 * with, shared by the accounts page and the header menu of an account or portfolio page.
 */
export function useAccountActionModals() {
  const [editor, setEditor] = useState<Editor>(null);
  const [archiving, setArchiving] = useState<Account | null>(null);
  const [recording, setRecording] = useState<Account | null>(null);
  const [toast, setToast] = useState<AccountToast | null>(null);
  const { save, archive } = useAccountsPageMutations({
    editor,
    closeEditor: () => setEditor(null),
    closeArchive: () => setArchiving(null),
    notify: setToast,
  });

  function openEditor(target: Exclude<Editor, null>) {
    setToast(null);
    save.reset();
    setEditor(target);
  }

  function openArchive(account: Account) {
    setToast(null);
    archive.reset();
    setArchiving(account);
  }

  function openRecording(account: Account) {
    setToast(null);
    setRecording(account);
  }

  const modalProps = {
    archive,
    archiving,
    closeArchive: () => {
      setArchiving(null);
      archive.reset();
    },
    closeEditor: () => {
      setEditor(null);
      save.reset();
    },
    closeRecording: () => setRecording(null),
    editor,
    onRecorded: () => {
      setRecording(null);
      setToast('recorded');
    },
    recording,
    save,
  };

  return {
    editor,
    archiving,
    recording,
    toast,
    setToast,
    save,
    archive,
    openEditor,
    openArchive,
    openRecording,
    modalProps,
  };
}
