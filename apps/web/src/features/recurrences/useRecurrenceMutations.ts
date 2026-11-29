import { unwrap, assertOk } from '@/lib/apiRequest';
import {
  archiveRecurrence,
  confirmRecurrence,
  dismissRecurrenceCandidate,
  restoreRecurrence,
  restoreRecurrenceCandidate,
  updateRecurrence,
  type CreateRecurrenceRequest,
  type Recurrence,
  type RecurrenceCandidate,
  type UpdateRecurrenceRequest,
} from '@cadran/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSubmissionKey } from '@/hooks/use-submission-key';
import { invalidateAccountBalances } from '@/features/accounts/invalidateAccountBalances';
import { idempotencyOptions } from '@/features/auth/apiOptions';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import type { Editor } from './recurrenceEditorState';
import {
  recurrenceErrorKind,
  recurrenceRequestError,
  type RecurrenceErrorKind,
} from './recurrenceError';

export type RecurrenceAction = 'archive' | 'restore' | 'dismiss' | 'undoDismissal';

export interface RecurrenceActionError {
  action: RecurrenceAction;
  kind: RecurrenceErrorKind;
}

interface UseRecurrenceMutationsOptions {
  /** The editor the create/edit mutation is bound to: `null`/`'create'` picks the create call. */
  editor: Editor;
  onArchived: () => void;
  onRestored: () => void;
  onSaved: () => void;
}

/**
 * The recurrences screen's five write operations - confirm or edit, dismiss a candidate,
 * undo that dismissal, and archive or restore a recurrence - and the one toast and one undo
 * banner they share.
 */
export function useRecurrenceMutations({
  editor,
  onArchived,
  onRestored,
  onSaved,
}: UseRecurrenceMutationsOptions) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<RecurrenceCandidate | null>(null);
  // A candidate that became a recurrence leaves the suggestions at once, whatever the detection
  // answers on its next refresh.
  const [confirmed, setConfirmed] = useState<ReadonlySet<string>>(new Set());

  const [actionError, setActionError] = useState<RecurrenceActionError | null>(null);
  /** One message for the four row actions: a new attempt or a success clears it. */
  function reportingErrors(action: RecurrenceAction) {
    return {
      onMutate: () => setActionError(null),
      onError: (error: unknown) =>
        setActionError({ action, kind: recurrenceErrorKind(error, true) ?? 'network' }),
    };
  }

  const submission = useSubmissionKey();
  const save = useMutation({
    mutationFn: async (body: CreateRecurrenceRequest | UpdateRecurrenceRequest) => {
      const result =
        editor && editor !== 'create' && 'id' in editor
          ? await withCsrfRetry(() =>
              updateRecurrence({
                path: { id: editor.id },
                body: body as UpdateRecurrenceRequest,
              }),
            )
          : await withCsrfRetry(() =>
              confirmRecurrence({
                ...idempotencyOptions(submission.keyFor(body)),
                body: body as CreateRecurrenceRequest,
              }),
            );
      return unwrap(result, recurrenceRequestError);
    },
    onSuccess: async (saved) => {
      submission.release();
      if (editor && editor !== 'create' && !('id' in editor)) {
        const { fingerprint } = editor;
        setConfirmed((current) => new Set(current).add(fingerprint));
      }
      onSaved();
      setNotice(t('recurrences.toasts.saved'));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['recurrences'] }),
        queryClient.invalidateQueries({ queryKey: ['recurrence-candidates'] }),
      ]);
      // Saving an automatic recurrence materialises its month on the server: the ledger moved.
      if (saved.autoCreate || !editor || editor === 'create' || !('id' in editor)) {
        await invalidateAccountBalances(queryClient);
      }
      if (saved.autoCreate) await queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
  });

  const dismiss = useMutation({
    ...reportingErrors('dismiss'),
    mutationFn: async (candidate: RecurrenceCandidate) => {
      const result = await withCsrfRetry(() =>
        dismissRecurrenceCandidate({
          body: { fingerprint: candidate.fingerprint },
        }),
      );
      assertOk(result, recurrenceRequestError);
      return candidate;
    },
    onSuccess: async (candidate) => {
      setActionError(null);
      setDismissed(candidate);
      setNotice(t('recurrences.toasts.dismissed'));
      await queryClient.invalidateQueries({ queryKey: ['recurrence-candidates'] });
    },
  });

  const undoDismissal = useMutation({
    ...reportingErrors('undoDismissal'),
    mutationFn: async (candidate: RecurrenceCandidate) => {
      const result = await withCsrfRetry(() =>
        restoreRecurrenceCandidate({
          path: { fingerprint: candidate.fingerprint },
        }),
      );
      assertOk(result, recurrenceRequestError);
    },
    onSuccess: async () => {
      setActionError(null);
      setDismissed(null);
      setNotice(t('recurrences.toasts.restored'));
      await queryClient.invalidateQueries({ queryKey: ['recurrence-candidates'] });
    },
  });

  const restore = useMutation({
    ...reportingErrors('restore'),
    mutationFn: async (recurrence: Recurrence) => {
      const result = await withCsrfRetry(() =>
        restoreRecurrence({
          path: { id: recurrence.id },
          body: { version: recurrence.version },
        }),
      );
      return unwrap(result, recurrenceRequestError);
    },
    onSuccess: async () => {
      setActionError(null);
      onRestored();
      setNotice(t('recurrences.toasts.unarchived'));
      await queryClient.invalidateQueries({ queryKey: ['recurrences'] });
    },
  });

  const archive = useMutation({
    ...reportingErrors('archive'),
    mutationFn: async (recurrence: Recurrence) => {
      const result = await withCsrfRetry(() =>
        archiveRecurrence({
          path: { id: recurrence.id },
          body: { version: recurrence.version },
        }),
      );
      return unwrap(result, recurrenceRequestError);
    },
    onSuccess: async () => {
      setActionError(null);
      onArchived();
      setNotice(t('recurrences.toasts.archived'));
      await queryClient.invalidateQueries({ queryKey: ['recurrences'] });
    },
  });

  return {
    actionError,
    archive,
    confirmed,
    dismiss,
    dismissed,
    notice,
    restore,
    save,
    setNotice,
    submitErrorKind: recurrenceErrorKind(save.error, save.isError),
    undoDismissal,
  };
}
