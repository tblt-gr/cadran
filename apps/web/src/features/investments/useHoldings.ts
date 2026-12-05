import { unwrap } from '@/lib/apiRequest';
import { readHoldings } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { operationRequestError } from '@/features/portfolio/portfolio-account/operations/operationError';

export type HoldingsViewMode = 'asset' | 'account';

export function parseHoldingsView(value: string | null): HoldingsViewMode {
  return value === 'asset' ? 'asset' : 'account';
}

/** One read of every holding. The key stays under `holdings`, which every portfolio write invalidates. */
export function useHoldings() {
  return useQuery({
    queryKey: ['holdings'],
    queryFn: async ({ signal }) => {
      const result = await readHoldings({ signal });
      return unwrap(result, operationRequestError);
    },
  });
}
