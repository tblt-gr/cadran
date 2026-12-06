import type { HoldingsHistory } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import {
  MultiLineChart,
  type LineSeries,
} from '@/components/ui/charts/multi-line-chart/MultiLineChart';
import { formatCalendarNumericDay } from '@/lib/decimal';
import { holdingsMoney } from '@/features/investments/holdingsFormat';
import { historyFigure } from './historyFigure';

/** The visible lines of the history on one scale; a hidden line is left out, the figures stay exact strings. */
export function HoldingsHistoryChart({
  assetCode,
  by,
  colors,
  hidden,
  highlightedKey,
  history,
}: {
  assetCode: string | null;
  by: HoldingsHistory['by'];
  colors: ReadonlyMap<string, string>;
  hidden: ReadonlySet<string>;
  highlightedKey: string | null;
  history: HoldingsHistory;
}) {
  const { t, i18n } = useTranslation();
  const gap = t('investments.history.gapNotCalculable');
  const shown = history.series.filter((series) => !hidden.has(series.key));
  const lines: LineSeries[] = shown.map((series) => ({
    color: colors.get(series.key) ?? 'var(--chart-allocation-1)',
    dashed: series.kind === 'UNSPLIT',
    figures: series.values.map((value) => historyFigure(value, assetCode, i18n.language, gap)),
    key: series.key,
    label: series.kind === 'UNSPLIT' ? t('investments.history.unsplitLabel') : series.label,
    values: series.values,
  }));
  const dateLabels = history.dates.map((date) => formatCalendarNumericDay(date));
  const hitLabels = history.dates.map((_, index) =>
    t('investments.history.hitLabel', {
      date: dateLabels[index],
      figures: lines
        .map((line, lineIndex) => {
          const value = shown[lineIndex].values[index] ?? null;
          return t('investments.history.hitFigure', {
            label: line.label,
            value: value === null ? gap : holdingsMoney(value, assetCode, i18n.language),
          });
        })
        .join(', '),
    }),
  );

  return (
    <MultiLineChart
      dateLabels={dateLabels}
      dates={history.dates}
      highlightedKey={highlightedKey}
      hitLabels={hitLabels}
      label={t(
        by === 'ACCOUNT'
          ? 'investments.history.chartLabelAccount'
          : 'investments.history.chartLabelAsset',
      )}
      series={lines}
      timeAxisLabel={t('investments.history.timeAxis')}
      valueAxisLabel={t('investments.history.valueAxis', { assetCode: assetCode ?? '' })}
    />
  );
}
