/** Calendar months as `YYYY-MM` text: integer arithmetic only, never a `Date` in a local zone. */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isMonth(value: string): boolean {
  return MONTH_PATTERN.test(value);
}

/** The month of a `YYYY-MM-DD` day. */
export function monthOf(day: string): string {
  return day.slice(0, 7);
}

/** The month `offset` months after (positive) or before (negative) `month`. */
export function shiftMonth(month: string, offset: number): string {
  const index = Number(month.slice(0, 4)) * 12 + (Number(month.slice(5, 7)) - 1) + offset;
  const year = String(Math.floor(index / 12)).padStart(4, '0');

  return `${year}-${String((index % 12) + 1).padStart(2, '0')}`;
}

export function previousMonth(month: string): string {
  return shiftMonth(month, -1);
}

/** The last day (`YYYY-MM-DD`) of a month, leap years included. */
export function lastDayOfMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const last = new Date(Date.UTC(year, Number(month.slice(5, 7)), 0)).getUTCDate();

  return `${month}-${String(last).padStart(2, '0')}`;
}

/** Brings a month inside `[earliest, latest]`; the one place month bounds are applied. */
export function clampMonth(month: string, earliest: string, latest: string): string {
  if (month > latest) return latest;
  return month < earliest ? earliest : month;
}

/** True only for a known bound: an unknown or absent first data month never rejects a month. */
export function isBeforeFirstDataMonth(month: string, firstDataMonth: string | null): boolean {
  return firstDataMonth !== null && month < firstDataMonth;
}
