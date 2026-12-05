import type { TransferLabelSuggestion } from '@cadran/api-client';
import type { TransferFormValues } from '@/features/transactions/transfer-editor/transferFormValues';

/** The label, both accounts and the amounts. The dates, note, state and fee are left as they are. */
export function applyTransferSuggestion(
  values: TransferFormValues,
  suggestion: TransferLabelSuggestion,
): TransferFormValues {
  return {
    ...values,
    label: suggestion.label,
    sourceAccountId: suggestion.sourceAccountId ?? values.sourceAccountId,
    targetAccountId: suggestion.targetAccountId ?? values.targetAccountId,
    sourceAmountValue: suggestion.sourceAmount.value,
    targetAmountValue: suggestion.targetAmount?.value ?? values.targetAmountValue,
  };
}
