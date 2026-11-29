import { unwrap } from '@/lib/apiRequest';
import { readInstrumentHolding } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { instrumentRequestError } from '@/features/investments/instruments/instrumentError';

export function useInstrumentHolding(id: string) {
  return useQuery({
    queryKey: ['instrument-holding', id],
    queryFn: async ({ signal }) => {
      const result = await readInstrumentHolding({ path: { id }, signal });
      return unwrap(result, instrumentRequestError);
    },
  });
}
