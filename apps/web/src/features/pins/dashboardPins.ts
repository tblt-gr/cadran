import type { DashboardPinIndicator, DashboardPins } from '@cadran/api-client';

export type DashboardPin = DashboardPins[number];

/** The server refuses a ninth card; the interface stops at the same bound. */
export const MAX_DASHBOARD_PINS = 8;

export type PinnableIndicator = DashboardPinIndicator['key'];

/** The twelve flow indicators of the monthly flows summary, in that order. */
export const PINNABLE_INDICATORS: readonly PinnableIndicator[] = [
  'cashIncome',
  'nonCashBenefits',
  'benefitSpending',
  'budgetExpenses',
  'uncategorizedExpenses',
  'budgetSurplus',
  'savingsTransfers',
  'cashSavingsRate',
  'savingsInflows',
  'savingsWithdrawals',
  'netSavingsTransfers',
  'netSavingsRate',
];

export function indicatorPin(key: PinnableIndicator): DashboardPin {
  return { kind: 'KPI', key };
}

export function goalPin(goalId: string): DashboardPin {
  return { kind: 'GOAL', goalId };
}

export function pinId(pin: DashboardPin): string {
  return pin.kind === 'KPI' ? `KPI:${pin.key}` : `GOAL:${pin.goalId}`;
}

export function isPinned(pins: readonly DashboardPin[], pin: DashboardPin): boolean {
  return pins.some((candidate) => pinId(candidate) === pinId(pin));
}

export function withoutPin(pins: readonly DashboardPin[], pin: DashboardPin): DashboardPin[] {
  return pins.filter((candidate) => pinId(candidate) !== pinId(pin));
}

/** Appends the pins that are not already there, up to the bound. */
export function withPins(
  pins: readonly DashboardPin[],
  added: readonly DashboardPin[],
): DashboardPin[] {
  const next = [...pins];
  for (const pin of added) {
    if (next.length < MAX_DASHBOARD_PINS && !isPinned(next, pin)) next.push(pin);
  }
  return next;
}

/** Swaps one card with its neighbour; an edge stays where it is. */
export function movePin(
  pins: readonly DashboardPin[],
  index: number,
  offset: -1 | 1,
): DashboardPin[] {
  const target = index + offset;
  if (target < 0 || target >= pins.length) return [...pins];
  const next = [...pins];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}
