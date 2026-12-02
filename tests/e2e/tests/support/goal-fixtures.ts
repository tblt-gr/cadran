import type { GoalEvaluation, GoalSummary, GoalVersion } from '@cadran/api-client';

export function goalVersion(overrides: Partial<GoalVersion> = {}): GoalVersion {
  return {
    versionNo: 1,
    effectiveFrom: '2026-01',
    valueType: 'AMOUNT',
    targetAmount: '1000',
    ratio: null,
    tolerance: '0',
    schedule: null,
    ...overrides,
  };
}

/** A monthly income floor over the whole workspace, unless overridden. */
export function goalSummary(overrides: Partial<GoalSummary> = {}): GoalSummary {
  return {
    id: '00000000-0000-7000-8000-000000000090',
    label: 'Objectif',
    periodicity: 'MONTHLY',
    startPeriod: '2026-01',
    endPeriod: null,
    metric: 'TOTAL_INCOME',
    direction: 'MINIMUM',
    scope: { type: 'WORKSPACE', label: 'Espace', archived: false },
    assetCode: 'EUR',
    currentVersion: goalVersion(),
    version: 1,
    warnings: [],
    status: null,
    ...overrides,
  };
}

export function goalEvaluation(overrides: Partial<GoalEvaluation> = {}): GoalEvaluation {
  return {
    goalId: '00000000-0000-7000-8000-000000000090',
    label: 'Objectif',
    periodicity: 'MONTHLY',
    metric: 'TOTAL_INCOME',
    scopeType: 'WORKSPACE',
    scopeRef: null,
    direction: 'MINIMUM',
    valueType: 'AMOUNT',
    columnKey: 'cashIncome',
    target: { value: '1000', assetCode: 'EUR' },
    achieved: null,
    gap: null,
    status: 'NOT_CALCULABLE',
    reason: null,
    formula: {
      key: 'goals.formula.amount',
      operands: { target: '1000', achieved: null, tolerance: null, income: null, ratio: null },
    },
    versionNo: 1,
    overrides: [],
    pace: null,
    tolerance: null,
    withinTolerance: null,
    ...overrides,
  };
}
