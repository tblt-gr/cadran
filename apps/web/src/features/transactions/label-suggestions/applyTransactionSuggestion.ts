import type { TransactionLabelSuggestion } from '@cadran/api-client';
import {
  categoryTypeForAmount,
  standaloneNature,
  type TransactionFormValues,
} from '@/features/transactions/transaction-form/transactionFormValues';
import { resolveDirection, toTypedAmount } from '@/lib/signedAmount';

/**
 * Overwrites what does not change from one occurrence to the next, read the way the edit form reads
 * a saved transaction. The dates, note, payment method and state are left as they are.
 */
export function applyTransactionSuggestion(
  values: TransactionFormValues,
  suggestion: TransactionLabelSuggestion,
): TransactionFormValues {
  const nature = standaloneNature(suggestion.nature);

  return {
    ...values,
    rawLabel: suggestion.label,
    nature,
    accountId: suggestion.accountId ?? values.accountId,
    counterparty: suggestion.counterparty ?? '',
    categoryId: suggestion.categoryId ?? '',
    categoryType:
      suggestion.categoryId === null ? null : categoryTypeForAmount(suggestion.amount.value),
    splitMode: false,
    splits: [],
    amountValue: toTypedAmount(suggestion.amount.value, resolveDirection(nature, null)),
  };
}
