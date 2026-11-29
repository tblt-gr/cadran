import type { GoalSummary } from '@cadran/api-client';
import type { TFunction } from 'i18next';
import { formatMonthLabel, shortMonthName, shortMonthYearLabel } from '@/lib/monthLabel';

type Span = Pick<GoalSummary, 'periodicity' | 'startPeriod' | 'endPeriod'>;

/**
 * How often a goal applies: "Chaque mois depuis nov. 2026", "Novembre 2026 uniquement",
 * "De janv. à juin 2026", "Chaque année depuis 2026", "Année 2026 uniquement", "De 2025 à 2027".
 */
export function goalRecurrence(goal: Span, t: TFunction, locale: string): string {
  const { startPeriod: start, endPeriod: end } = goal;
  if (goal.periodicity === 'YEARLY') {
    if (end === null) return t('goals.panel.recurrence.yearlyOpen', { start });
    if (end === start) return t('goals.panel.recurrence.yearlySingle', { year: start });
    return t('goals.panel.recurrence.range', { start, end });
  }
  if (end === null) {
    return t('goals.panel.recurrence.monthlyOpen', { start: shortMonthYearLabel(start, locale) });
  }
  if (end === start) {
    return t('goals.panel.recurrence.monthlySingle', { month: formatMonthLabel(start, locale) });
  }
  // Within one year the year is stated once, at the end.
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return t('goals.panel.recurrence.range', {
    start: sameYear ? shortMonthName(start, locale) : shortMonthYearLabel(start, locale),
    end: shortMonthYearLabel(end, locale),
  });
}
