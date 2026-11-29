import { MONTH_PATTERN } from '@/lib/month';
import { monthName } from '@/lib/monthLabel';

/** A `YYYY-MM` value, or null when the text is not a calendar month. */
export function parseMonthEnd(value: string | null): string | null {
  return value !== null && MONTH_PATTERN.test(value) ? value : null;
}

/** The path that opens the valuation modal of a due month. */
export function monthEndPath(accountId: string, month: string): string {
  return `/portfolios/${accountId}?tab=valuations&monthEnd=${month}`;
}

/** The month name, with its year only when the due months span several years and would be ambiguous. */
export function dueMonthLabel(month: string, dueMonths: readonly string[], locale: string): string {
  const years = new Set(dueMonths.map((due) => due.slice(0, 4)));
  return years.size > 1
    ? `${monthName(month, locale)} ${month.slice(0, 4)}`
    : monthName(month, locale);
}
