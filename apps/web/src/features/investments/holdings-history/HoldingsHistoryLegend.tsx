import { ColorDot } from '@/components/ui/color-dot/ColorDot';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { UnrealizedGain } from '@/features/portfolio/unrealized-gain/UnrealizedGain';
import { useTranslation } from 'react-i18next';
import { historyFigure } from './historyFigure';
import type { HistoryRow } from './holdingsHistoryRows';
import styles from './HoldingsHistoryLegend.module.css';

/** How many placeholder rows stand in for the legend while the history loads. */
const PENDING_ROWS = 3;

interface HoldingsHistoryLegendProps {
  assetCode: string | null;
  /** Null while the reads are pending: the same rows with their figures as blocks. */
  rows: HistoryRow[] | null;
  hidden: ReadonlySet<string>;
  onHighlight: (key: string | null) => void;
  onToggle: (key: string) => void;
}

/** One row per line: colour mark, label, current value and signed unrealised gain, all from the holdings read. */
export function HoldingsHistoryLegend({
  assetCode,
  rows,
  hidden,
  onHighlight,
  onToggle,
}: HoldingsHistoryLegendProps) {
  const { t, i18n } = useTranslation();
  if (rows === null) {
    return (
      <ul aria-label={t('investments.history.legend')} className={styles.legend}>
        {Array.from({ length: PENDING_ROWS }, (_, index) => (
          <li key={index}>
            <button className={styles.row} disabled type="button">
              <span className={styles.label}>
                <span className={styles.name}>
                  <SkeletonBlock className={styles.pendingLabel} />
                </span>
              </span>
              <span className={styles.figure}>
                <SkeletonBlock className={styles.pendingFigure} />
              </span>
              <span className={styles.figure}>
                <SkeletonBlock className={styles.pendingFigure} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul aria-label={t('investments.history.legend')} className={styles.legend}>
      {rows.map((row) => {
        const { series } = row;
        const label =
          series.kind === 'UNSPLIT' ? t('investments.history.unsplitLabel') : series.label;
        const off = hidden.has(series.key);
        return (
          <li key={series.key}>
            <button
              aria-label={`${t('investments.history.legendToggle')} : ${label}`}
              aria-pressed={!off}
              className={styles.row}
              data-hidden={off ? '' : undefined}
              onBlur={() => onHighlight(null)}
              onClick={() => onToggle(series.key)}
              onFocus={() => onHighlight(series.key)}
              onMouseEnter={() => onHighlight(series.key)}
              onMouseLeave={() => onHighlight(null)}
              type="button"
            >
              <span className={styles.label}>
                <ColorDot color={row.color} />
                <span className={styles.name}>{label}</span>
                {off ? (
                  <span className="sr-only">{t('investments.history.legendHidden')}</span>
                ) : null}
              </span>
              <span className={styles.figure}>
                {historyFigure(
                  row.currentValue,
                  assetCode,
                  i18n.language,
                  t('investments.history.valueNotCalculable'),
                )}
              </span>
              <span className={styles.figure}>
                {row.gain === null ? (
                  <EmptyValue
                    label={
                      series.kind === 'UNSPLIT'
                        ? t('investments.history.unsplitGain')
                        : t('investments.table.gainNotCalculable')
                    }
                  />
                ) : (
                  <UnrealizedGain assetCode={assetCode ?? ''} value={row.gain} />
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
