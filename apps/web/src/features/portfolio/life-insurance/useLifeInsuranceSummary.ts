import { unwrap, problemError } from '@/lib/apiRequest';
import { readLifeInsuranceSummary } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
export function useLifeInsuranceSummary(accountId: string, asOf: string, enabled = true) {
  return useQuery({
    queryKey: ['life-insurance-summary', accountId, asOf],
    enabled,
    queryFn: async ({ signal }) => {
      const result = await readLifeInsuranceSummary({
        path: { accountId },
        query: { asOf },
        signal,
      });
      return unwrap(result, problemError);
    },
  });
}
