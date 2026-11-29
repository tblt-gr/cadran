import type { AnnualCell } from '@cadran/api-client';
import type { ParseKeys } from 'i18next';
import { formatMonthLabel } from '@/lib/monthLabel';
import { formatAnnualValue } from './annualFormat';
import { FLOW_SERIES_IDS, type FlowEntry } from './chartGeometry';

function exact(cell: AnnualCell, assetCode: string | null, locale: string, reasonText: string) {
  return cell.value === null
    ? reasonText
    : formatAnnualValue(cell.value, 'FLOW', assetCode, locale);
}

/** Month (or year) first, then income, expenses and balance, each as the backend's exact figure. */
export function flowTooltipLines(
  entry: FlowEntry,
  assetCode: string | null,
  locale: string,
  t: (key: ParseKeys) => string,
): string[] {
  return [
    /^\d{4}-\d{2}$/.test(entry.key) ? formatMonthLabel(entry.key, locale) : entry.key,
    ...FLOW_SERIES_IDS.map(
      (id) =>
        `${t(`reports.annual.indicators.${id}`)} : ${exact(entry[id], assetCode, locale, t('reports.annual.notCalculable'))}`,
    ),
  ];
}
