import type { Holdings, HoldingsHistory, HoldingsHistorySeries } from '@cadran/api-client';

/** One line of the legend: the series, its colour and the two figures of the holdings read. */
export interface HistoryRow {
  color: string;
  /** The current value of the holdings read; null when it cannot be calculated. */
  currentValue: string | null;
  /** The signed unrealised gain of the holdings read; null when it cannot be calculated. */
  gain: string | null;
  series: HoldingsHistorySeries;
}

/**
 * Pairs every series with the current value and gain the holdings read already holds for it:
 * nothing is recomputed here, a figure the server does not give stays missing.
 */
export function historyRows(
  history: HoldingsHistory,
  holdings: Holdings,
  colors: ReadonlyMap<string, string>,
): HistoryRow[] {
  return history.series.map((series) => {
    const account = holdings.accounts.find((entry) => entry.accountId === series.accountId);
    const item = holdings.items.find((entry) => entry.instrument.id === series.key);
    const unsplit = holdings.allocation.byInstrument.find((slice) => slice.key === series.key);
    const figures =
      series.kind === 'ACCOUNT'
        ? { currentValue: account?.securitiesValue ?? null, gain: account?.unrealizedGain ?? null }
        : series.kind === 'INSTRUMENT'
          ? { currentValue: item?.value ?? null, gain: item?.unrealizedGain ?? null }
          : { currentValue: unsplit?.value ?? null, gain: null };
    return { ...figures, color: colors.get(series.key) ?? 'var(--chart-allocation-1)', series };
  });
}
