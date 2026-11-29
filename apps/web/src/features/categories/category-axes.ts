import type { CreateCategoryRequest, MonthlyLedger } from '@cadran/api-client';

export type AnalyticAxis = CreateCategoryRequest['defaultAnalyticAxes'][number];

/**
 * The only list of the axes, in display order: need first, then regularity, then usage. The
 * generator emits the axes as a type only, so the tuple is kept by hand and checked below.
 */
export const ANALYTIC_AXES = [
  'ESSENTIAL',
  'DISCRETIONARY',
  'FIXED',
  'VARIABLE',
  'PERSONAL',
  'PROFESSIONAL',
] as const;

type ListedAxis = (typeof ANALYTIC_AXES)[number];
type GeneratedAxis = AnalyticAxis | Exclude<MonthlyLedger['axis'], null>;
// Never read: it stops compiling when this list and the generated unions drift apart.
type AssertExhaustive = [
  Exclude<GeneratedAxis, ListedAxis>,
  Exclude<ListedAxis, GeneratedAxis>,
] extends [never, never]
  ? true
  : ['ANALYTIC_AXES is out of sync with the generated axis union', never];
const _exhaustive: AssertExhaustive = true;
void _exhaustive;

/** The given axes in display order, whatever order they were selected or stored in. */
export function sortAxes(axes: readonly AnalyticAxis[]): AnalyticAxis[] {
  return ANALYTIC_AXES.filter((axis) => axes.includes(axis));
}

/** Adds the axis, or removes it when already there, keeping display order. */
export function toggleAxis(axes: readonly AnalyticAxis[], axis: AnalyticAxis): AnalyticAxis[] {
  return sortAxes(
    axes.includes(axis) ? axes.filter((candidate) => candidate !== axis) : [...axes, axis],
  );
}
