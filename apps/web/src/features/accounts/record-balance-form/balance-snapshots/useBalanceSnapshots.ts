import { unwrap } from '@/lib/apiRequest';
import {
  correctAccountBalance,
  listAccountBalances,
  withdrawAccountBalance,
  type AccountBalanceSnapshot,
  type CorrectAccountBalanceRequest,
} from '@cadran/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { accountRequestError } from '@/features/accounts/accountError';
import { invalidateAccountBalances } from '@/features/accounts/invalidateAccountBalances';

export function useBalanceSnapshots(accountId: string) {
  return useQuery({
    queryKey: ['account-balances', accountId],
    queryFn: async ({ signal }) => {
      const result = await listAccountBalances({
        path: { id: accountId },
        query: { page: 1, pageSize: 100 },
        signal,
      });
      return unwrap(result, accountRequestError);
    },
  });
}

export function useWithdrawBalance(accountId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (snapshot: AccountBalanceSnapshot) => {
      const result = await withCsrfRetry(() =>
        withdrawAccountBalance({
          path: { id: accountId, snapshotId: snapshot.id },
          body: { version: snapshot.version },
        }),
      );
      return unwrap(result, accountRequestError);
    },
    onSuccess: async () => {
      await invalidateAccountBalances(queryClient);
    },
  });
}

/** Amends a manual snapshot where it stands: same row, same date, no replacement. */
export function useCorrectBalance(accountId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      snapshot,
      body,
    }: {
      snapshot: AccountBalanceSnapshot;
      body: CorrectAccountBalanceRequest;
    }) => {
      const result = await withCsrfRetry(() =>
        correctAccountBalance({
          path: { id: accountId, snapshotId: snapshot.id },
          body,
        }),
      );
      return unwrap(result, accountRequestError);
    },
    // A stale or refused correction means the list on screen is out of date.
    onError: async () => {
      await queryClient.invalidateQueries({ queryKey: ['account-balances', accountId] });
    },
    onSuccess: async () => {
      await invalidateAccountBalances(queryClient);
    },
  });
}
