import type { TransferLabelSuggestion } from '@cadran/api-client';
import { useState } from 'react';
import type { TransferFormValues } from '@/features/transactions/transfer-editor/transferFormValues';
import { applyTransferSuggestion } from './applyTransferSuggestion';

/** Fills a new transfer from a previous one and keeps what the hints say about it. */
export function useAppliedTransferSuggestion(
  replace: (next: (current: TransferFormValues) => TransferFormValues) => void,
  lockedSourceAccountId: string | undefined,
) {
  const [applied, setApplied] = useState<TransferLabelSuggestion | null>(null);

  function apply(suggestion: TransferLabelSuggestion) {
    // A source fixed by the screen that opened the form is never replaced, nor made the target.
    const allowed = lockedSourceAccountId
      ? {
          ...suggestion,
          sourceAccountId: null,
          targetAccountId:
            suggestion.targetAccountId === lockedSourceAccountId
              ? null
              : suggestion.targetAccountId,
        }
      : suggestion;
    replace((current) => applyTransferSuggestion(current, allowed));
    setApplied(suggestion);
  }

  return { applied, apply, forget: () => setApplied(null) };
}
