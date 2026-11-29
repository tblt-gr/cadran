import { unwrap } from '@/lib/apiRequest';
import {
  createTransactionRefund,
  getTransactionRefundable,
  type Account,
  type CreateRefundRequest,
  type Transaction,
} from '@cadran/api-client';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatCalendarShortDay } from '@/lib/decimal';
import { Modal } from '@/components/ui/modal/Modal';
import { idempotencyOptions } from '@/features/auth/apiOptions';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import {
  transactionErrorDetail,
  transactionErrorKind,
  transactionRequestError,
} from '@/features/transactions/transactionError';
import { useSubmissionKey } from '@/hooks/use-submission-key';
import { RefundForm } from './RefundForm';
import { RefundFormSkeleton } from './RefundFormSkeleton';

interface RefundEditorProps {
  accounts: Account[];
  close: () => void;
  onSaved: () => Promise<void>;
  transaction: Transaction;
}

/** Reads the server-owned proposal before opening the pure refund form. */
export function RefundEditor({ accounts, close, onSaved, transaction }: RefundEditorProps) {
  const { t, i18n } = useTranslation();
  const refundable = useQuery({
    queryKey: ['transaction-refundable', transaction.id],
    queryFn: async ({ signal }) => {
      const result = await getTransactionRefundable({
        path: { id: transaction.id },
        signal,
      });
      return unwrap(result, transactionRequestError);
    },
    // A fresh proposal remounts the form and drops the draft: only an explicit invalidation may
    // bring one, and a reopened editor never reuses a cached one.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  });
  // Lives in the editor, above the form that remounts with each fresh proposal.
  const submission = useSubmissionKey();
  const save = useMutation({
    mutationFn: async (body: CreateRefundRequest) => {
      const key = submission.keyFor(body);
      const result = await withCsrfRetry(() =>
        createTransactionRefund({
          ...idempotencyOptions(key),
          path: { id: transaction.id },
          body,
        }),
      );
      return unwrap(result, transactionRequestError);
    },
    onSuccess: async () => {
      submission.release();
      close();
      // Follow-up read: its failure must not turn the committed refund into a fresh write.
      await onSaved().catch(() => undefined);
    },
  });

  return (
    <Modal close={close} intent="create" title={t('transactions.refund.title')}>
      <p>
        {t('transactions.refund.originalContext', {
          label: transaction.displayLabel,
          date: formatCalendarShortDay(transaction.bookedOn, i18n.language),
        })}
      </p>
      {refundable.isPending ? <RefundFormSkeleton /> : null}
      {refundable.isError ? <p role="alert">{t('transactions.refund.error')}</p> : null}
      {refundable.data ? (
        <RefundForm
          // Remounts when a fresher proposal lands, so the form never seeds
          // its amount and splits from a balance a just-created refund has
          // already consumed.
          key={refundable.dataUpdatedAt}
          accounts={accounts}
          onSubmit={(body) => save.mutate(body)}
          pending={save.isPending}
          proposal={refundable.data}
          submitError={transactionErrorKind(save.error, save.isError)}
          submitErrorDetail={transactionErrorDetail(save.error)}
        />
      ) : null}
    </Modal>
  );
}
