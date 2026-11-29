import type { CreateTransferRequest, Transfer } from '@cadran/api-client';
import { useRef, useState } from 'react';

/** Submits once at a time. The caller's transfer mutation refreshes the reads it moves. */
export function useTransferSubmit({
  onSubmit,
  onSaved,
}: {
  onSubmit: (body: CreateTransferRequest) => Promise<Transfer>;
  onSaved: () => void;
}) {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);

  async function submit(body: CreateTransferRequest) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    try {
      await onSubmit(body);
      onSaved();
    } catch {
      // The transfer mutation owns its error presentation.
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return { pending, submit };
}
