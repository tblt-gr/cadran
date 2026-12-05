import type { HoldingsHistory } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { ColorDot } from '@/components/ui/color-dot/ColorDot';
import { SkeletonTableRows } from '@/components/ui/skeleton/Skeleton';
import { formatCalendarNumericDay } from '@/lib/decimal';
import { historyFigure } from './historyFigure';
import styles from './HoldingsHistoryTable.module.css';

/** The chart's figures as a table, newest first: a date column and one column per line, or its pending rows. */
export function HoldingsHistoryTable({
  assetCode,
  colors,
  history,
}: {
  assetCode: string | null;
  colors: ReadonlyMap<string, string>;
  /** Null while the history is pending. */
  history: HoldingsHistory | null;
}) {
  const { t, i18n } = useTranslation();
  const label = (kind: string, name: string) =>
    kind === 'UNSPLIT' ? t('investments.history.unsplitLabel') : name;
  const series = history?.series ?? [];
  const dates = (history?.dates ?? []).map((date, index) => ({ date, index })).reverse();

  return (
    <div
      aria-label={t('investments.history.tableLabel')}
      className={styles.scroll}
      role="region"
      tabIndex={0}
    >
      <table>
        <caption className="sr-only">{t('investments.history.tableLabel')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('investments.history.date')}</th>
            {series.map((line) => (
              <th key={line.key} scope="col">
                <span className={styles.head}>
                  <ColorDot color={colors.get(line.key) ?? null} />
                  {label(line.kind, line.label)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        {history === null ? (
          <SkeletonTableRows columns={1} rows={4} />
        ) : (
          <tbody>
            {dates.map(({ date, index }) => (
              <tr key={date}>
                <th scope="row">{formatCalendarNumericDay(date)}</th>
                {series.map((line) => (
                  <td key={line.key}>
                    {historyFigure(
                      line.values[index] ?? null,
                      assetCode,
                      i18n.language,
                      t('investments.history.gapNotCalculable'),
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        )}
      </table>
    </div>
  );
}
