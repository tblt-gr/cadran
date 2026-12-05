import type { ChartPeriod } from '@/lib/chartPeriodRange';

export const HOLDINGS_HISTORY_PERIODS: readonly ChartPeriod[] = [
  'ALL',
  'LAST_24_MONTHS',
  'LAST_12_MONTHS',
  'YTD',
];

export const DEFAULT_HOLDINGS_HISTORY_PERIOD: ChartPeriod = 'LAST_12_MONTHS';
