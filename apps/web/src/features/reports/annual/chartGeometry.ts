import type { AnnualCell, AnnualFlowMonth } from '@cadran/api-client';
import { compareUnsignedDecimals, decimalRatioForGeometry } from '@/lib/decimal';

function magnitude(value: string): string {
  return value.startsWith('-') ? value.slice(1) : value;
}

/**
 * Scales exact decimals to [-1, 1] for drawing only. Every displayed figure stays the backend's
 * exact string; the number returned here is a bounded geometry coordinate.
 */
export function scaleForGeometry(values: (string | null)[]): (number | null)[] {
  let largest = '0';
  for (const value of values) {
    if (value !== null && compareUnsignedDecimals(magnitude(value), largest) > 0) {
      largest = magnitude(value);
    }
  }
  return values.map((value) => {
    if (value === null || compareUnsignedDecimals(largest, '0') === 0)
      return value === null ? null : 0;
    const ratio = decimalRatioForGeometry(magnitude(value), largest);
    return value.startsWith('-') ? -ratio : ratio;
  });
}

export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export const FLOW_SERIES_IDS = ['cashIncome', 'budgetExpenses', 'budgetSurplus'] as const;

export type FlowCells = Record<(typeof FLOW_SERIES_IDS)[number], AnnualCell>;

/** One time bucket of the flow chart: `YYYY-MM` for a month, `YYYY` for a whole year. */
export type FlowEntry = FlowCells & { key: string };

export type FlowPoint = Record<(typeof FLOW_SERIES_IDS)[number], number | null> & { key: string };

export function flowEntry(month: AnnualFlowMonth): FlowEntry {
  return { ...month, key: month.month };
}

/** One shared scale for the income/expense bars and surplus trajectory; expenses always sit below zero. */
export function flowChartData(entries: readonly FlowEntry[]): FlowPoint[] {
  const scaled = scaleForGeometry(
    entries.flatMap((entry) =>
      FLOW_SERIES_IDS.map((id) => {
        const { value } = entry[id];
        return id === 'budgetExpenses' && value !== null && !value.startsWith('-')
          ? `-${value}`
          : value;
      }),
    ),
  );
  return entries.map((entry, index) => {
    const [cashIncome = null, budgetExpenses = null, budgetSurplus = null] = scaled.slice(
      index * FLOW_SERIES_IDS.length,
    );
    return { key: entry.key, cashIncome, budgetExpenses, budgetSurplus };
  });
}

/**
 * X-axis ticks of a monthly series: the first point, then every January. Without the first point
 * only the years are labelled, so a series started mid-year does not label its first months.
 */
export function yearStartTicks(keys: readonly string[], includeFirst = true): string[] {
  return keys.filter((key, index) => (includeFirst && index === 0) || /(^|-)01$/.test(key));
}
