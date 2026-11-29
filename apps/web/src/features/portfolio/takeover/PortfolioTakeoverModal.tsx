import { unwrap } from '@/lib/apiRequest';
import { recordPortfolioTakeover, type PortfolioTakeoverRequest } from '@cadran/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal/Modal';
import { idempotencyOptions } from '@/features/auth/apiOptions';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { useSubmissionKey } from '@/hooks/use-submission-key';
import { invalidatePortfolioReads } from '@/lib/queryInvalidation';
import { DiscardTakeoverDialog } from './DiscardTakeoverDialog';
import { PortfolioTakeoverForm } from './PortfolioTakeoverForm';
import { takeoverRequestError, takeoverSaveMessage, TakeoverRequestError } from './takeoverError';
import { mapTakeoverErrors } from './takeoverRequest';

/**
 * Records the takeover. The idempotency key is reused only for an identical body, so a retry
 * after a lost answer replays the first result while an edited body gets a fresh key.
 */
export function PortfolioTakeoverModal({
  account,
  defaultDate,
  onClose,
  onSaved,
}: {
  account: { id: string; label: string; assetCode: string };
  defaultDate: string;
  onClose: () => void;
  /** Called with the takeover date once everything is recorded. */
  onSaved: (takenOverOn: string) => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const submission = useSubmissionKey();
  const [dirty, setDirty] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const save = useMutation({
    mutationFn: async (request: PortfolioTakeoverRequest) => {
      const { headers } = idempotencyOptions(submission.keyFor(request));
      const result = await withCsrfRetry(() =>
        recordPortfolioTakeover({
          headers,
          path: { accountId: account.id },
          body: request,
        }),
      );
      return unwrap(result, takeoverRequestError);
    },
    onSuccess: async (takeover) => {
      submission.release();
      onSaved(takeover.takenOverOn);
      await invalidatePortfolioReads(client, account.id, {
        operations: true,
        valuations: true,
        takeover: true,
      });
    },
  });

  const refusal = save.error instanceof TakeoverRequestError ? save.error : null;
  return (
    <>
      <Modal
        close={() => (dirty ? setConfirming(true) : onClose())}
        eyebrow={account.label}
        intent="create"
        title={t('portfolio.takeover.enter')}
      >
        <PortfolioTakeoverForm
          account={account}
          defaultDate={defaultDate}
          onEdit={() => setDirty(true)}
          onSubmit={(request) => save.mutate(request)}
          pending={save.isPending}
          saveMessage={takeoverSaveMessage(save.error)}
          serverErrors={refusal ? mapTakeoverErrors(refusal.errors) : undefined}
        />
      </Modal>
      {confirming ? (
        <DiscardTakeoverDialog onContinue={() => setConfirming(false)} onDiscard={onClose} />
      ) : null}
    </>
  );
}
