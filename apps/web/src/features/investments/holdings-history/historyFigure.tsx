import type { ReactNode } from 'react';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { MoneyValue } from '@/components/ui/money-value/MoneyValue';
import { holdingsMoney } from '@/features/investments/holdingsFormat';

/** An exact figure of the history in its asset; a gap is a dash that says why, never a zero. */
export function historyFigure(
  value: string | null,
  assetCode: string | null,
  locale: string,
  gapLabel: string,
): ReactNode {
  return value === null ? (
    <EmptyValue label={gapLabel} />
  ) : (
    <MoneyValue value={holdingsMoney(value, assetCode, locale)} />
  );
}
