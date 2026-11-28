import { unwrap, problemError } from '@/lib/apiRequest';
import { readLifeInsuranceContract } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
export function useLifeInsuranceContract(accountId: string, enabled = true) {
  return useQuery({
    queryKey: ['life-insurance-contract', accountId],
    enabled,
    queryFn: async ({ signal }) => {
      const result = await readLifeInsuranceContract({
        path: { accountId },
        signal,
      });
      return unwrap(result, problemError);
    },
  });
}
