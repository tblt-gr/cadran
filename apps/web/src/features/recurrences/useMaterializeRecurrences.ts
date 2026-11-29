import { isOk } from '@/lib/apiRequest';
import { materializeRecurrences } from '@cadran/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { invalidateLedgerReads } from '@/lib/queryInvalidation';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';

/**
 * Asks the server once per application load to create the current month's transactions of the
 * automatic recurrences. The use case is idempotent, so a repeat is harmless; a failure is silent
 * and non-blocking because the next load retries.
 */
export function useMaterializeRecurrences(): void {
  const queryClient = useQueryClient();
  // A ref survives the development double effect, which a module flag would not survive in tests.
  const requested = useRef(false);

  useEffect(() => {
    if (requested.current) return;
    requested.current = true;

    void (async () => {
      try {
        const result = await withCsrfRetry(() => materializeRecurrences({ body: {} }));
        if (!isOk(result)) return;
        if (result.data.transactionsCreated + result.data.transactionsBooked === 0) return;

        await invalidateLedgerReads(queryClient);
      } catch {
        // Silent by design: nothing is lost, the next load runs the same idempotent call.
      }
    })();
  }, [queryClient]);
}
