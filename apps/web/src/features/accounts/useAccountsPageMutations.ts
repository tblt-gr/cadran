import { unwrap } from '@/lib/apiRequest';
import {
  archiveAccount,
  createAccount,
  updateAccount,
  type Account,
  type CreateAccountRequest,
  type UpdateAccountRequest,
} from '@cadran/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateAccountReads } from '@/lib/queryInvalidation';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { navigateFromPage } from '@/hooks/use-client-navigation';
import { accountRequestError, AccountRequestError } from './accountError';

type Editor = Account | 'create' | null;

/**
 * The two mutations AccountsPage offers: create/edit and archive. Grouped here
 * because they share the same invalidation and the same stale-state recovery:
 * a stale version or an already archived account means the list is behind the
 * server, so the next attempt should read current data instead of failing the
 * same way again.
 */
export function useAccountsPageMutations({
  editor,
  closeEditor,
  closeArchive,
  notify,
}: {
  editor: Editor;
  closeEditor: () => void;
  closeArchive: () => void;
  notify: (message: 'saved' | 'archived') => void;
}) {
  const queryClient = useQueryClient();

  async function refreshOnStaleState(error: unknown) {
    if (
      error instanceof AccountRequestError &&
      (error.kind === 'stale' || error.kind === 'archived')
    ) {
      await invalidateAccountReads(queryClient);
    }
  }

  const save = useMutation({
    mutationFn: async (body: CreateAccountRequest | UpdateAccountRequest) => {
      const result =
        editor && editor !== 'create'
          ? await withCsrfRetry(() =>
              updateAccount({
                path: { id: editor.id },
                body: body as UpdateAccountRequest,
              }),
            )
          : await withCsrfRetry(() => createAccount({ body: body as CreateAccountRequest }));

      return unwrap(result, accountRequestError);
    },
    onError: refreshOnStaleState,
    onSuccess: async (account) => {
      const creating = editor === 'create';
      closeEditor();
      notify('saved');
      await invalidateAccountReads(queryClient);
      // A new securities account is empty: land where its held positions are entered.
      if (creating && account?.kind === 'PORTFOLIO' && account.valuationMode === 'PORTFOLIO')
        navigateFromPage(`/portfolios/${account.id}?tab=positions`);
    },
  });

  const archive = useMutation({
    mutationFn: async (account: Account) => {
      const result = await withCsrfRetry(() =>
        archiveAccount({
          path: { id: account.id },
          body: { version: account.version },
        }),
      );
      return unwrap(result, accountRequestError);
    },
    onError: refreshOnStaleState,
    onSuccess: async () => {
      closeArchive();
      notify('archived');
      await invalidateAccountReads(queryClient);
    },
  });

  return { save, archive };
}
