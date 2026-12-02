import type { Instrument, InstrumentPage, Transaction, TransactionPage } from '@cadran/api-client';

const rowId = (index: number) => `00000000-0000-7000-8000-${String(index).padStart(12, '0')}`;

/** A booked card payment of the synthetic list, numbered from `index`. */
export function transaction(index: number, overrides: Partial<Transaction> = {}): Transaction {
  const label = `Mouvement ${index}`;
  return {
    id: rowId(index + 1),
    accountId: rowId(900_000),
    amount: { value: '-1.00', assetCode: 'EUR' },
    originalAmount: null,
    exchangeRate: null,
    nature: 'EXPENSE',
    state: 'BOOKED',
    source: 'MANUAL',
    sourceRef: null,
    bookedOn: '2026-11-01',
    valueOn: null,
    authorizedOn: null,
    rawLabel: label,
    userLabel: null,
    displayLabel: label,
    counterparty: null,
    note: null,
    paymentMethod: null,
    mcc: null,
    maskedCard: null,
    bankReference: null,
    splits: [],
    version: 1,
    createdAt: '2026-11-01T10:00:00+00:00',
    updatedAt: '2026-11-01T10:00:00+00:00',
    voidedAt: null,
    transferId: null,
    refundOriginalId: null,
    refundOriginalLabel: null,
    refundedAmount: null,
    reviewReason: null,
    reconciliationCandidateIds: [],
    reconciledIntoId: null,
    autoBook: false,
    ...overrides,
  };
}

export function transactionPage(
  items: Transaction[],
  nextCursor: string | null = null,
): TransactionPage {
  return { items, nextCursor, hasMore: nextCursor !== null, pageSize: 50 };
}

export function instrument(index: number, overrides: Partial<Instrument> = {}): Instrument {
  return {
    id: rowId(index + 1),
    name: `Instrument ${index + 1}`,
    isin: null,
    ticker: `T${index}`,
    venueMic: null,
    instrumentType: 'ETF',
    assetClass: 'EQUITY',
    region: 'WORLD',
    currencyCode: 'EUR',
    quantityPrecision: 6,
    pricePrecision: 4,
    source: 'MANUAL',
    reviewed: true,
    reviewedAt: '2026-01-01T00:00:00Z',
    status: 'ACTIVE',
    used: false,
    version: 1,
    ...overrides,
  };
}

export function instrumentPage(items: Instrument[], page: number, total: number): InstrumentPage {
  return { items, page, pageSize: 20, total };
}
