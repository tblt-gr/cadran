import type { TransactionLabelSuggestion } from '@cadran/api-client';
import { useState, type Dispatch, type SetStateAction } from 'react';
import type { SavedCategory } from '@/features/transactions/transaction-form/transaction-category-field/TransactionCategoryField';
import type { TransactionFormValues } from '@/features/transactions/transaction-form/transactionFormValues';
import { applyTransactionSuggestion } from './applyTransactionSuggestion';

/**
 * Fills a new transaction from a previous one and remembers what it was filled from: the hints,
 * until the label is typed again, and the identity of the copied category, which the picker has
 * no other way to name.
 */
export function useAppliedTransactionSuggestion(
  setValues: Dispatch<SetStateAction<TransactionFormValues>>,
  onAccountChosen: () => void,
) {
  const [applied, setApplied] = useState<TransactionLabelSuggestion | null>(null);
  const [category, setCategory] = useState<SavedCategory | null>(null);

  function apply(suggestion: TransactionLabelSuggestion) {
    setValues((current) => {
      const next = applyTransactionSuggestion(current, suggestion);

      // An axes override made for the previous category no longer describes this one.
      return next.categoryId === current.categoryId
        ? next
        : { ...next, analyticAxes: null, categoryDefaultAxes: null };
    });
    // Without this the default account would come back over the copied one.
    if (suggestion.accountId !== null) onAccountChosen();
    setCategory(
      suggestion.categoryId === null
        ? null
        : {
            color: suggestion.categoryColor,
            icon: suggestion.categoryIcon,
            id: suggestion.categoryId,
            label: suggestion.categoryLabel ?? '',
          },
    );
    setApplied(suggestion);
  }

  return { applied, apply, category, forget: () => setApplied(null) };
}
