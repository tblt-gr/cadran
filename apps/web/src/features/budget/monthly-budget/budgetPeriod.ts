import type { MonthlyLedger } from '@cadran/api-client';
import { isMonth, lastDayOfMonth, monthOf } from '@/lib/month';
import { ANALYTIC_AXES } from '@/features/categories/category-axes';

export type BudgetAxis = Exclude<MonthlyLedger['axis'], null>;
export type ParsedBudgetMonth =
  { kind: 'valid'; month: string } | { kind: 'invalid' } | { kind: 'future' };

export const BUDGET_AXES: readonly BudgetAxis[] = ANALYTIC_AXES;

export function parseBudgetMonth(month: string, today: string): ParsedBudgetMonth {
  if (!isMonth(month)) return { kind: 'invalid' };
  if (month > monthOf(today)) return { kind: 'future' };

  return { kind: 'valid', month };
}

export function defaultDayForMonth(month: string, today: string): string {
  return month === monthOf(today) ? today : lastDayOfMonth(month);
}

export function readAxis(search: string): BudgetAxis | null {
  const axis = new URLSearchParams(search).get('axis');
  return BUDGET_AXES.find((candidate) => candidate === axis) ?? null;
}

/** `/budget/YYYY/MM`; the month is a `YYYY-MM` key. */
export function monthHref(month: string, axis: BudgetAxis | null): string {
  const search = axis === null ? '' : `?axis=${axis}`;
  return `/budget/${month.slice(0, 4)}/${month.slice(5)}${search}`;
}

/** The annual report of a year; the multi-year mode and its options live in the query string. */
export function annualHref(year: number | string, search = ''): string {
  return `/budget/${year}${search}`;
}

export type BudgetMonthRoute =
  { kind: 'month'; periodKey: string } | { kind: 'redirect'; href: string };

/**
 * Resolves the `/budget/:year/:month` segments. A month outside 1..12 never reaches the page:
 * a complete year clamps to January or December, the year in progress to January or to the
 * current month. Digits are compared as text, so no number conversion can overflow.
 */
export function resolveBudgetMonthRoute(
  year: string,
  month: string,
  today: string,
): BudgetMonthRoute {
  const negative = month.startsWith('-');
  const digits = (negative ? month.slice(1) : month).replace(/^0+(?=\d)/, '');
  const inRange = !negative && digits.length <= 2 && Number(digits) >= 1 && Number(digits) <= 12;
  const target = (value: string) => ({
    kind: 'redirect' as const,
    href: `/budget/${year}/${value}`,
  });
  if (inRange) {
    const padded = digits.padStart(2, '0');
    return padded === month ? { kind: 'month', periodKey: `${year}-${padded}` } : target(padded);
  }
  if (Number(year) > Number(today.slice(0, 4)))
    return { kind: 'month', periodKey: `${year}-${month}` };
  const belowRange = negative || Number(digits) === 0;
  if (belowRange) return target('01');
  return target(year === today.slice(0, 4) ? today.slice(5, 7) : '12');
}
