import { unwrap } from '@/lib/apiRequest';
import {
  archiveAccountGroup,
  createAccountGroup,
  updateAccountGroup,
  type AccountGroup,
  type CreateAccountGroupRequest,
  type UpdateAccountGroupRequest,
} from '@cadran/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateGroupReads } from '@/lib/queryInvalidation';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { GroupRequestError, groupRequestError } from '@/features/account-groups/groupError';

interface AccountGroupWritesOptions {
  /** The group being edited, 'create' for a new one, null when no editor is open. */
  editor: AccountGroup | 'create' | null;
  onSaved: () => void;
  onArchived: () => void;
}

/** Create, update and archive writes of the groups page, with the views a group feeds refreshed. */
export function useAccountGroupWrites({ editor, onSaved, onArchived }: AccountGroupWritesOptions) {
  const queryClient = useQueryClient();

  async function refreshOnStaleState(error: unknown) {
    if (error instanceof GroupRequestError && error.kind === 'stale') {
      await invalidateGroupReads(queryClient);
    }
  }

  const save = useMutation({
    mutationFn: async (body: CreateAccountGroupRequest | UpdateAccountGroupRequest) => {
      const result =
        editor && editor !== 'create'
          ? await withCsrfRetry(() =>
              updateAccountGroup({
                path: { id: editor.id },
                body: body as UpdateAccountGroupRequest,
              }),
            )
          : await withCsrfRetry(() =>
              createAccountGroup({ body: body as CreateAccountGroupRequest }),
            );

      return unwrap(result, groupRequestError);
    },
    onSuccess: async () => {
      onSaved();
      await invalidateGroupReads(queryClient);
    },
    onError: (error) => {
      void refreshOnStaleState(error);
    },
  });

  const archive = useMutation({
    mutationFn: async (group: AccountGroup) => {
      const result = await withCsrfRetry(() =>
        archiveAccountGroup({
          path: { id: group.id },
          body: { version: group.version },
        }),
      );
      return unwrap(result, groupRequestError);
    },
    onSuccess: async () => {
      onArchived();
      await invalidateGroupReads(queryClient);
    },
    onError: (error) => {
      void refreshOnStaleState(error);
    },
  });

  return { save, archive };
}
