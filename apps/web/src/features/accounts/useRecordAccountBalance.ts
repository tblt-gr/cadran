import { recordAccountBalance, type RecordAccountBalanceRequest } from '@cadran/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { unwrap } from '@/lib/apiRequest';
import { invalidateLedgerReads, invalidateRecordedBalanceReads } from '@/lib/queryInvalidation';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { accountRequestError, AccountRequestError } from './accountError';

/** The one manual balance write, whichever screen opens the form. */
export function useRecordAccountBalance(onRecorded: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      accountId,
      body,
    }: {
      accountId: string;
      body: RecordAccountBalanceRequest;
    }) => {
      const result = await withCsrfRetry(() =>
        recordAccountBalance({ path: { id: accountId }, body }),
      );
      return unwrap(result, accountRequestError);
    },
    onError: async (error, { accountId }) => {
      if (
        error instanceof AccountRequestError &&
        (error.kind === 'stale' || error.kind === 'archived')
      ) {
        await invalidateRecordedBalanceReads(queryClient, accountId);
      }
    },
    onSuccess: async () => {
      onRecorded();
      await invalidateLedgerReads(queryClient);
    },
  });
}
