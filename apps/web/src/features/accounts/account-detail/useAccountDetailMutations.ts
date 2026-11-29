import { unwrap } from '@/lib/apiRequest';
import {
  createTransaction,
  createTransfer,
  type CreateTransactionRequest,
  type CreateTransferRequest,
} from '@cadran/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateLedgerReads } from '@/lib/queryInvalidation';
import { idempotencyOptions } from '@/features/auth/apiOptions';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { transactionRequestError } from '@/features/transactions/transactionError';
import { useSubmissionKey } from '@/hooks/use-submission-key';

/**
 * The two writes a detail page can trigger for its account: a prefilled
 * transaction and a transfer. Both raise the same ledger event.
 */
export function useAccountDetailMutations({
  reloadAfterWrite,
  onTransactionSaved,
  onTransferSaved,
}: {
  reloadAfterWrite: () => Promise<void>;
  onTransactionSaved: () => void;
  onTransferSaved: () => void;
}) {
  const queryClient = useQueryClient();

  // One key owner per opened create modal; the ledger releases it when the modal closes.
  const transactionDraft = useSubmissionKey();
  const transferDraft = useSubmissionKey();

  /** Follow-up reads: a failure here must not surface as a failed, retryable write. */
  async function refreshAfterWrite() {
    try {
      await invalidateLedgerReads(queryClient, reloadAfterWrite);
    } catch {
      // The write is committed; the reads refresh on their next trigger.
    }
  }

  const saveTransaction = useMutation({
    mutationFn: async (body: CreateTransactionRequest) => {
      const key = transactionDraft.keyFor(body);
      const result = await withCsrfRetry(() =>
        createTransaction({ ...idempotencyOptions(key), body }),
      );
      return unwrap(result, transactionRequestError);
    },
    onSuccess: async () => {
      transactionDraft.release();
      onTransactionSaved();
      await refreshAfterWrite();
    },
  });

  const saveTransfer = useMutation({
    mutationFn: async (body: CreateTransferRequest) => {
      const key = transferDraft.keyFor(body);
      const result = await withCsrfRetry(() =>
        createTransfer({ ...idempotencyOptions(key), body }),
      );
      return unwrap(result, transactionRequestError);
    },
    onSuccess: async () => {
      transferDraft.release();
      await refreshAfterWrite();
    },
  });

  return {
    transactionDraft,
    transferDraft,
    saveTransaction,
    saveTransfer,
    completeTransfer: onTransferSaved,
  };
}
