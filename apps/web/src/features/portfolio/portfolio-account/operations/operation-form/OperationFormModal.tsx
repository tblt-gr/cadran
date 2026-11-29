import { invalidatePortfolioReads } from '@/lib/queryInvalidation';
import { unwrap } from '@/lib/apiRequest';
import {
  correctPortfolioOperation,
  recordPortfolioOperation,
  type PortfolioOperation,
  type PortfolioOperationRequest,
} from '@cadran/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal/Modal';
import { idempotencyOptions } from '@/features/auth/apiOptions';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import {
  isStaleOperationError,
  operationFieldErrors,
  operationRequestError,
} from '@/features/portfolio/portfolio-account/operations/operationError';
import { useSubmissionKey } from '@/hooks/use-submission-key';
import { OperationForm } from './OperationForm';

interface Submission {
  request: PortfolioOperationRequest;
  reason: string | null;
}

/**
 * Creates an operation, or replaces one when `operation` is given. The idempotency key
 * is reused only for an identical body, so a retry after a lost answer replays the
 * first result while an edited body gets a fresh key.
 */
export function OperationFormModal({
  account,
  onClose,
  onSaved,
  onStale,
  operation,
  today,
}: {
  account: { id: string; assetCode: string; kind?: string };
  onClose: () => void;
  onSaved: () => void;
  onStale: () => void;
  operation?: PortfolioOperation;
  today: string;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const submission = useSubmissionKey();
  const save = useMutation({
    mutationFn: async ({ request, reason }: Submission) => {
      const { headers } = idempotencyOptions(submission.keyFor({ request, reason }));
      const result = await withCsrfRetry(() =>
        operation
          ? correctPortfolioOperation({
              headers,
              path: { id: operation.id },
              body: { version: operation.version, reason, operation: request },
            })
          : recordPortfolioOperation({
              headers,
              path: { accountId: account.id },
              body: request,
            }),
      );
      return unwrap(result, operationRequestError);
    },
    onSuccess: async () => {
      submission.release();
      onSaved();
      await invalidatePortfolioReads(client, account.id, { operations: true });
    },
    onError: async (error) => {
      if (!isStaleOperationError(error)) return;
      onClose();
      onStale();
      await client.invalidateQueries({ queryKey: ['portfolio-operations', account.id] });
    },
  });

  return (
    <Modal
      intent={operation ? 'edit' : 'create'}
      close={onClose}
      title={
        operation ? t('portfolio.account.form.editTitle') : t('portfolio.account.form.newTitle')
      }
    >
      <OperationForm
        account={account}
        fieldErrors={operationFieldErrors(save.error, t)}
        onSubmit={(request, reason) => save.mutate({ request, reason })}
        operation={operation}
        pending={save.isPending}
        saveError={save.error}
        today={today}
      />
    </Modal>
  );
}
