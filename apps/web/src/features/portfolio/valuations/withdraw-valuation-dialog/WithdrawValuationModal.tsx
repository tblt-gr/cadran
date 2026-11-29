import { invalidatePortfolioReads } from '@/lib/queryInvalidation';
import { assertOk } from '@/lib/apiRequest';
import { withdrawPortfolioValuation, type PortfolioValuationSummary } from '@cadran/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal/Modal';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { formatCalendarNumericDay } from '@/lib/decimal';
import {
  isStaleValuationError,
  valuationRequestError,
  valuationSaveMessage,
} from '@/features/portfolio/valuations/valuationError';
import { WithdrawValuationDialog } from './WithdrawValuationDialog';

/** The mutation lives here so its error is discarded whenever the modal closes. */
export function WithdrawValuationModal({
  onClose,
  onStale,
  valuation,
}: {
  onClose: () => void;
  onStale: () => void;
  valuation: PortfolioValuationSummary;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const withdraw = useMutation({
    mutationFn: async () => {
      const result = await withCsrfRetry(() =>
        withdrawPortfolioValuation({
          path: { id: valuation.id },
          body: { version: valuation.version },
        }),
      );
      assertOk(result, valuationRequestError);
      return result.data;
    },
    onSuccess: async () => {
      onClose();
      await invalidatePortfolioReads(client, valuation.accountId, { valuations: true });
    },
    onError: async (error) => {
      if (!isStaleValuationError(error)) return;
      onStale();
      await invalidatePortfolioReads(client, valuation.accountId, { valuations: true });
    },
  });

  return (
    <Modal intent="confirm" close={onClose} title={t('portfolio.valuations.withdraw.title')}>
      <p>
        {t('portfolio.explanation.source.VALUATION', {
          date: formatCalendarNumericDay(valuation.valuedOn),
        })}
      </p>
      <WithdrawValuationDialog
        onCancel={onClose}
        error={valuationSaveMessage(withdraw.error)}
        onConfirm={() => withdraw.mutate()}
        pending={withdraw.isPending}
      />
    </Modal>
  );
}
