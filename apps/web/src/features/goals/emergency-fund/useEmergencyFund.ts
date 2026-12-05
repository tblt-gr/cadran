import { unwrap } from '@/lib/apiRequest';
import {
  readEmergencyFundCoverage,
  readEmergencyFundPolicy,
  updateEmergencyFundPolicy,
  type UpdateEmergencyFundPolicyRequest,
} from '@cadran/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { goalRequestError } from '@/features/goals/goalError';
import { invalidateAccountReads } from '@/lib/queryInvalidation';

const COVERAGE_KEY = ['emergency-fund'] as const;
const POLICY_KEY = ['emergency-fund-policy'] as const;

export function useEmergencyFundCoverage() {
  return useQuery({
    queryKey: COVERAGE_KEY,
    queryFn: async ({ signal }) => {
      const result = await readEmergencyFundCoverage({ signal });
      return unwrap(result, goalRequestError);
    },
  });
}

export function useEmergencyFundPolicy(enabled: boolean) {
  return useQuery({
    enabled,
    queryKey: POLICY_KEY,
    queryFn: async ({ signal }) => {
      const result = await readEmergencyFundPolicy({ signal });
      return unwrap(result, goalRequestError);
    },
  });
}

/** Saves the policy and its accounts, then refreshes every read either one drives. */
export function useUpdateEmergencyFundPolicy() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateEmergencyFundPolicyRequest) => {
      const result = await withCsrfRetry(() => updateEmergencyFundPolicy({ body }));
      return unwrap(result, goalRequestError);
    },
    onSettled: async () => {
      // Covers the coverage and policy reads too, along with the account list and detail.
      await invalidateAccountReads(queryClient);
    },
  });
}
