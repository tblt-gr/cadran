import type { TransferLabelSuggestion } from '@cadran/api-client';
import { describe, expect, it } from 'vitest';
import type { TransferFormValues } from '@/features/transactions/transfer-editor/transferFormValues';
import { applyTransferSuggestion } from './applyTransferSuggestion';

const draft: TransferFormValues = {
  sourceAccountId: 'default-source',
  targetAccountId: '',
  sourceAmountValue: '',
  targetAmountValue: '7',
  bookedOn: '2026-11-10',
  valueOn: '2026-11-11',
  label: 'epa',
  note: 'A note',
  hasFee: true,
  feeValue: '1.50',
  state: 'PENDING',
};

const savings: TransferLabelSuggestion = {
  kind: 'TRANSFER',
  label: 'Épargne mensuelle',
  sourceAccountId: 'current',
  targetAccountId: 'savings',
  sourceAmount: { value: '200.00', assetCode: 'EUR' },
  targetAmount: null,
  amountVariation: null,
  occurrences: 3,
  lastBookedOn: '2026-11-05',
};

describe('applyTransferSuggestion', () => {
  it('copies the label, both accounts and the source amount only', () => {
    expect(applyTransferSuggestion(draft, savings)).toEqual({
      ...draft,
      label: 'Épargne mensuelle',
      sourceAccountId: 'current',
      targetAccountId: 'savings',
      sourceAmountValue: '200.00',
    });
  });

  it('copies the target amount of a cross-asset transfer and keeps an account not offered', () => {
    const next = applyTransferSuggestion(draft, {
      ...savings,
      sourceAccountId: null,
      targetAmount: { value: '216.40', assetCode: 'USD' },
    });

    expect(next).toMatchObject({
      sourceAccountId: 'default-source',
      targetAccountId: 'savings',
      targetAmountValue: '216.40',
    });
  });
});
