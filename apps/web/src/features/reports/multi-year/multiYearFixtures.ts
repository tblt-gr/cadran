import type { MultiYearReport } from '@cadran/api-client';

function cell(
  value: string | null,
  overrides: Partial<MultiYearReport['years'][number]['cells'][string]> = {},
) {
  return {
    value,
    reason: value === null ? 'PARTIAL_YEAR' : null,
    asOf: null,
    change: null,
    changeRatio: null,
    changeReason: value === null ? 'PARTIAL_YEAR' : 'PARTIAL_YEAR',
    ...overrides,
  };
}

export const multiYearReport: MultiYearReport = {
  from: 2024,
  to: 2026,
  availableFrom: 2010,
  inflationAdjusted: false,
  incompleteMonths: 'exclude',
  columns: [
    { id: 'cashIncome', label: 'Revenus', kind: 'FLOW', assetCode: 'EUR', known: true },
    { id: 'endNetWorth', label: 'Patrimoine net', kind: 'STOCK', assetCode: 'EUR', known: true },
    { id: 'cashSavingsRate', label: 'Taux d’épargne', kind: 'RATE', assetCode: null, known: true },
  ],
  years: [
    {
      year: 2024,
      state: 'COMPLETE',
      countedMonths: 12,
      snapshotMonths: 12,
      liveMonths: 0,
      metricPolicy: { state: 'SINGLE', version: 1 },
      flows: {
        assetCode: 'EUR',
        cashIncome: { value: '22000', reason: null },
        budgetExpenses: { value: '15000', reason: null },
        budgetSurplus: { value: '7000', reason: null },
      },
      cells: {
        cashIncome: cell('22000', { changeReason: null }),
        endNetWorth: cell('50000', { asOf: '2024-12', changeReason: null }),
        cashSavingsRate: cell('0.2', { changeReason: null }),
      },
    },
    {
      year: 2025,
      state: 'COMPLETE',
      countedMonths: 12,
      snapshotMonths: 12,
      liveMonths: 0,
      metricPolicy: { state: 'SINGLE', version: 1 },
      flows: {
        assetCode: 'EUR',
        cashIncome: { value: '22000', reason: null },
        budgetExpenses: { value: '15000', reason: null },
        budgetSurplus: { value: '7000', reason: null },
      },
      cells: {
        cashIncome: cell('24000', {
          change: '2000',
          changeRatio: '0.0909090909090909090909',
          changeReason: null,
        }),
        endNetWorth: cell('55000', {
          asOf: '2025-12',
          change: '5000',
          changeRatio: '0.1',
          changeReason: null,
        }),
        cashSavingsRate: cell('0.25', { change: '0.05', changeReason: null }),
      },
    },
    {
      year: 2026,
      state: 'PARTIAL',
      countedMonths: 9,
      snapshotMonths: 8,
      liveMonths: 1,
      metricPolicy: { state: 'SINGLE', version: 1 },
      flows: {
        assetCode: 'EUR',
        cashIncome: { value: '22000', reason: null },
        budgetExpenses: { value: '15000', reason: null },
        budgetSurplus: { value: '7000', reason: null },
      },
      cells: {
        cashIncome: cell('18000', {
          change: null,
          changeRatio: null,
          changeReason: 'PARTIAL_YEAR',
        }),
        endNetWorth: cell('58000', {
          asOf: '2026-09',
          change: null,
          changeRatio: null,
          changeReason: 'PARTIAL_YEAR',
        }),
        cashSavingsRate: cell('0.22', { change: null, changeReason: 'PARTIAL_YEAR' }),
      },
    },
  ],
  summary: {
    cashIncome: {
      average: '23000',
      averageReason: null,
      minimum: { value: '22000', year: 2024 },
      maximum: { value: '24000', year: 2025 },
    },
    endNetWorth: {
      average: '52500',
      averageReason: null,
      minimum: { value: '50000', year: 2024 },
      maximum: { value: '55000', year: 2025 },
    },
    cashSavingsRate: {
      average: '0.225',
      averageReason: null,
      minimum: { value: '0.2', year: 2024 },
      maximum: { value: '0.25', year: 2025 },
    },
  },
  quality: 'PARTIAL',
  detailedPeriod: {
    cashIncome: {
      total: '190000',
      totalReason: null,
      average: '5277.78',
      averageReason: null,
      median: '5333.33',
      medianReason: null,
      minimum: { value: '1500', month: '2026-01' },
      maximum: { value: '3000', month: '2025-12' },
      extremesReason: null,
      quality: 'PARTIAL',
    },
    endNetWorth: {
      total: null,
      totalReason: 'NOT_ADDITIVE',
      average: '54000',
      averageReason: null,
      median: '54000',
      medianReason: null,
      minimum: { value: '50000', month: '2024-01' },
      maximum: { value: '58000', month: '2026-09' },
      extremesReason: null,
      quality: 'PARTIAL',
    },
    cashSavingsRate: {
      total: null,
      totalReason: 'NOT_ADDITIVE',
      average: '0.22',
      averageReason: null,
      median: '0.22',
      medianReason: null,
      minimum: { value: '0.18', month: '2026-01' },
      maximum: { value: '0.25', month: '2025-12' },
      extremesReason: null,
      quality: 'PARTIAL',
    },
  },
  topExpenseCategories: {
    assetCode: 'EUR',
    reason: null,
    quality: 'PARTIAL',
    items: [
      { categoryId: 'rent', label: 'Loyer', color: null, total: '27000', share: '0.6' },
      { categoryId: 'food', label: 'Courses', color: null, total: '18000', share: '0.4' },
    ],
    other: null,
  },
};
