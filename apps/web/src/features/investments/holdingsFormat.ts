import { formatAmount, formatCalendarDay, formatFinancialDecimal } from '@/lib/decimal';

/** An amount in its asset, or the bare figure when the accounts do not share one unit. */
export function holdingsMoney(value: string, assetCode: string | null, locale: string): string {
  return assetCode === null
    ? formatFinancialDecimal(value, locale)
    : formatAmount(value, assetCode, locale);
}

export function holdingsDay(isoDay: string, locale: string): string {
  return formatCalendarDay(isoDay, locale);
}

/** A holding or total that is only a missing figure is told in words, never as zero. */
export function isNoInvestmentAccount(holdings: {
  quality: string;
  items: readonly unknown[];
  unsplitAccounts: readonly unknown[];
  totals: { reason: string | null };
}): boolean {
  return (
    holdings.quality === 'NOT_CALCULABLE' &&
    holdings.items.length === 0 &&
    holdings.unsplitAccounts.length === 0 &&
    holdings.totals.reason === 'NO_VALUATION'
  );
}
