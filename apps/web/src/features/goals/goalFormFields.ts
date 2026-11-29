import type {
  GoalMetric,
  GoalPeriodicity,
  GoalScopeType,
  GoalSummary,
  GoalValueType,
} from '@cadran/api-client';
import type { GoalScheduleValue } from './goal-schedule-editor/GoalScheduleEditor';

export const goalMetrics: GoalMetric[] = [
  'TOTAL_INCOME',
  'TOTAL_SPENDING',
  'NET_SAVINGS_TRANSFERS',
  'BUDGET_SURPLUS',
  'SAVINGS_RATE',
  'NET_SAVINGS_RATE',
  'CATEGORY_SPENDING',
  'AXIS_SPENDING',
  'ACCOUNT_CONTRIBUTIONS',
  'NET_WORTH',
  'ACCOUNT_BALANCE',
];

export function isStockMetric(metric: GoalMetric): boolean {
  return metric === 'NET_WORTH' || metric === 'ACCOUNT_BALANCE';
}

/** The rate metrics hold a target rate. */
export function isRateMetric(metric: GoalMetric): boolean {
  return metric === 'SAVINGS_RATE' || metric === 'NET_SAVINGS_RATE';
}

/** Mirrors the API matrix: a rate metric takes only `RATE`, a rolling share only a monthly goal. */
export function valueTypesFor(metric: GoalMetric, periodicity: GoalPeriodicity): GoalValueType[] {
  if (isStockMetric(metric) || metric === 'TOTAL_INCOME') {
    return ['AMOUNT'];
  }
  if (metric === 'TOTAL_SPENDING') return ['AMOUNT', 'INCOME_SHARE'];
  if (isRateMetric(metric)) return ['RATE'];
  return periodicity === 'MONTHLY'
    ? ['AMOUNT', 'INCOME_SHARE', 'ROLLING_INCOME_SHARE']
    : ['AMOUNT', 'INCOME_SHARE'];
}

/** First `YYYY-MM` month a goal covers. */
export function firstGoalMonth(periodicity: GoalPeriodicity, startPeriod: string): string {
  return periodicity === 'MONTHLY' ? startPeriod : `${startPeriod}-01`;
}

/** Last `YYYY-MM` month a goal covers, null for a goal without end. */
export function lastGoalMonth(
  periodicity: GoalPeriodicity,
  endPeriod: string | null,
): string | null {
  if (endPeriod === null) return null;
  return periodicity === 'MONTHLY' ? endPeriod : `${endPeriod}-12`;
}

export function scopeFor(metric: GoalMetric): GoalScopeType {
  return metric === 'CATEGORY_SPENDING'
    ? 'CATEGORY'
    : metric === 'AXIS_SPENDING'
      ? 'AXIS'
      : metric === 'ACCOUNT_CONTRIBUTIONS' || metric === 'ACCOUNT_BALANCE'
        ? 'ACCOUNT'
        : 'WORKSPACE';
}

/** The schedule editor's initial value: the goal's current one when editing, else a blank linear default. */
export function initialSchedule(goal?: GoalSummary): GoalScheduleValue {
  const schedule = goal?.currentVersion.schedule;
  return schedule
    ? { mode: schedule.mode, parts: schedule.parts.map((part) => part.amount) }
    : { mode: 'LINEAR', parts: Array(12).fill('') };
}

/** Mirrors the API bound on how far a correction may reach back, the current month included. */
export const MAX_CORRECTION_MONTHS = 120;
