import type { InterfacePreferences } from '@cadran/api-client';

export const PERFORMANCE_COLUMN_IDS = [
  'startValue',
  'deposits',
  'withdrawals',
  'endValue',
  'gain',
  'realized',
  'unrealizedChange',
  'income',
  'fees',
  'feesPaid',
  'taxes',
  'modifiedDietz',
  'timeWeighted',
  'moneyWeighted',
] as const;

export type PerformanceColumnId = (typeof PERFORMANCE_COLUMN_IDS)[number];

type ColumnsByAccount = InterfacePreferences['performanceColumns'];

/** The stored list in table order. Unknown ids are dropped; an empty result shows every column. */
export function shownColumns(stored: readonly string[] | undefined): readonly string[] {
  const known = PERFORMANCE_COLUMN_IDS.filter((id) => stored?.includes(id));
  return known.length ? known : PERFORMANCE_COLUMN_IDS;
}

/**
 * The change that stores the columns of one account. "Every column" is the absence of an entry.
 * `accountIds`, when known, prunes the entries of accounts that no longer exist.
 */
export function columnsPatch(
  accountId: string,
  columns: readonly string[],
  accountIds?: readonly string[],
) {
  return (current: Pick<InterfacePreferences, 'performanceColumns'>) => {
    const next: ColumnsByAccount = Object.fromEntries(
      Object.entries(current.performanceColumns).filter(
        ([id]) => id !== accountId && (accountIds === undefined || accountIds.includes(id)),
      ),
    );
    const shown = shownColumns(columns);
    if (shown.length < PERFORMANCE_COLUMN_IDS.length) next[accountId] = [...shown];
    return { performanceColumns: next };
  };
}
