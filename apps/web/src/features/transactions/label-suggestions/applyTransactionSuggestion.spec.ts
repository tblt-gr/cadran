import type { TransactionLabelSuggestion } from '@cadran/api-client';
import { describe, expect, it } from 'vitest';
import type { TransactionFormValues } from '@/features/transactions/transaction-form/transactionFormValues';
import { applyTransactionSuggestion } from './applyTransactionSuggestion';

const draft: TransactionFormValues = {
  accountId: 'default-account',
  analyticAxes: null,
  amountValue: '1',
  authorizedOn: '2026-11-01',
  bankReference: 'REF',
  bookedOn: '2026-11-10',
  categoryId: '',
  categoryDefaultAxes: null,
  categoryType: null,
  counterparty: 'Typed',
  maskedCard: '1234',
  mcc: '5411',
  nature: 'EXPENSE',
  note: 'A note',
  paymentMethod: 'DIRECT_DEBIT',
  rawLabel: 'loy',
  userLabel: '',
  splitMode: true,
  splits: [{ key: 'row', amount: '1', categoryId: 'x' } as TransactionFormValues['splits'][number]],
  state: 'PENDING',
  valueOn: '2026-11-11',
};

const rent: TransactionLabelSuggestion = {
  kind: 'TRANSACTION',
  label: 'Loyer',
  nature: 'EXPENSE',
  accountId: 'rent-account',
  categoryId: 'housing',
  categoryLabel: 'Logement',
  categoryColor: '#4F6D7A',
  categoryIcon: 'home',
  counterparty: 'SCI Les Tilleuls',
  amount: { value: '-850.00', assetCode: 'EUR' },
  amountVariation: null,
  occurrences: 12,
  lastBookedOn: '2026-11-05',
};

describe('applyTransactionSuggestion', () => {
  it('overwrites the copied fields and nothing else', () => {
    expect(applyTransactionSuggestion(draft, rent)).toEqual({
      ...draft,
      rawLabel: 'Loyer',
      nature: 'EXPENSE',
      accountId: 'rent-account',
      counterparty: 'SCI Les Tilleuls',
      categoryId: 'housing',
      categoryType: 'EXPENSE',
      splitMode: false,
      splits: [],
      amountValue: '850.00',
    });
  });

  it('keeps the account and empties the category and counterparty when none is offered', () => {
    const next = applyTransactionSuggestion(draft, {
      ...rent,
      accountId: null,
      categoryId: null,
      counterparty: null,
    });

    expect(next).toMatchObject({
      accountId: 'default-account',
      categoryId: '',
      categoryType: null,
      counterparty: '',
    });
  });

  it('keeps the exact decimals and the sign the nature does not imply', () => {
    const next = applyTransactionSuggestion(draft, {
      ...rent,
      nature: 'INCOME',
      amount: { value: '1234.567890123456789', assetCode: 'EUR' },
    });

    expect(next.amountValue).toBe('1234.567890123456789');
    expect(next.categoryType).toBe('INCOME');
  });
});
