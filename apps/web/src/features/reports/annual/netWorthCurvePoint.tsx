import type { CurvePoint } from '@/components/ui/charts/curve-chart/CurveChart';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { formatAnnualValue } from './annualFormat';

export interface NetWorthCurveInput {
  assetCode: string | null;
  key: string;
  label: string;
  locale: string;
  /** Localised "not calculable", said for a point without a value. */
  notCalculable: string;
  /** Localised cause of a missing value, when the API gave one. */
  reason: string | null;
  value: string | null;
}

/** One net worth point of a curve; a missing value breaks the line and says why. */
export function netWorthCurvePoint({
  assetCode,
  key,
  label,
  locale,
  notCalculable,
  reason,
  value,
}: NetWorthCurveInput): CurvePoint {
  const text = value === null ? null : formatAnnualValue(value, 'STOCK', assetCode, locale);
  const missing = reason === null ? notCalculable : `${notCalculable} : ${reason}`;

  return {
    axisLabel: label,
    geometryValue: value,
    hitLabel: `${label}, ${text ?? missing}`,
    key,
    tooltipTitle: label,
    value: text ?? <EmptyValue label={notCalculable} reason={reason} />,
  };
}
