import { unwrap } from '@/lib/apiRequest';
import {
  activateMetricPolicy,
  createMetricPolicy,
  listMetricPolicies,
  type ActivateMetricPolicyRequest,
  type CreateMetricPolicyRequest,
  type MetricPolicyCatalog,
} from '@cadran/api-client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import { metricPolicyRequestError } from './metricPolicyError';

const metricPoliciesQueryKey = ['metric-policies'] as const;

export function useMetricPolicies() {
  return useQuery<MetricPolicyCatalog>({
    queryKey: metricPoliciesQueryKey,
    queryFn: async ({ signal }) => {
      const result = await listMetricPolicies({ signal });
      return unwrap(result, metricPolicyRequestError);
    },
  });
}

/**
 * Changing the policy changes what monthly figures mean, so every cached
 * report and budget read is dropped along with the catalog.
 */
function useInvalidateAfterPolicyChange() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}

export function useCreateMetricPolicy(onDone: () => void) {
  const invalidate = useInvalidateAfterPolicyChange();
  return useMutation({
    mutationFn: async (body: CreateMetricPolicyRequest) => {
      const result = await withCsrfRetry(() => createMetricPolicy({ body }));
      return unwrap(result, metricPolicyRequestError);
    },
    onSuccess: async () => {
      onDone();
      await invalidate();
    },
  });
}

export function useActivateMetricPolicy(onDone: () => void) {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateAfterPolicyChange();
  return useMutation({
    mutationFn: async (body: ActivateMetricPolicyRequest) => {
      const result = await withCsrfRetry(() => activateMetricPolicy({ body }));
      return unwrap(result, metricPolicyRequestError);
    },
    onSuccess: async () => {
      onDone();
      await invalidate();
    },
    onError: async () => {
      // A stale or unknown version means the catalog on screen is out of date.
      await queryClient.invalidateQueries({ queryKey: metricPoliciesQueryKey });
    },
  });
}
