import type { Holdings } from '@cadran/api-client';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChartPeriodControl } from '@/components/ui/chart-period-control/ChartPeriodControl';
import { CurveChartSkeleton } from '@/components/ui/charts/curve-chart/CurveChartSkeleton';
import { Disclosure } from '@/components/ui/disclosure/Disclosure';
import { SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { useAccountGroupIdentities } from '@/features/accounts/useAccountGroupIdentities';
import { useChartPlate } from '@/hooks/use-chart-plate';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';
import { chartPeriodFrom, type ChartPeriod } from '@/lib/chartPeriodRange';
import type { HoldingsViewMode } from '@/features/investments/useHoldings';
import { HoldingsHistoryChart } from './HoldingsHistoryChart';
import { HoldingsHistoryLegend } from './HoldingsHistoryLegend';
import { HoldingsHistoryTable } from './HoldingsHistoryTable';
import { chosenGroupColors } from '@/features/account-groups/group-color';
import { seriesColors } from './holdingsHistoryColors';
import { DEFAULT_HOLDINGS_HISTORY_PERIOD, HOLDINGS_HISTORY_PERIODS } from './holdingsHistoryPeriod';
import { historyRows } from './holdingsHistoryRows';
import { useHoldingsHistory } from './useHoldingsHistory';
import styles from './HoldingsHistoryCard.module.css';

interface HoldingsHistoryCardProps {
  /** Null while the holdings read is pending: the card then shows its loading state. */
  holdings: Holdings | null;
  view: HoldingsViewMode;
}

/** The value of each account, or of each instrument, over time: one line each, a legend and the same figures as a table. */
export function HoldingsHistoryCard({ holdings, view }: HoldingsHistoryCardProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const by = view === 'account' ? 'ACCOUNT' : 'INSTRUMENT';
  const today = useWorkspaceToday();
  const [period, setPeriod] = useState<ChartPeriod>(DEFAULT_HOLDINGS_HISTORY_PERIOD);
  const [tableOpen, setTableOpen] = useState(false);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const history = useHoldingsHistory(by, chartPeriodFrom(period, today), today);
  const { plate, theme } = useChartPlate();
  const groups = useAccountGroupIdentities(by === 'ACCOUNT');
  const data = history.data?.by === by ? history.data : undefined;
  const pending =
    holdings === null ||
    (data === undefined && !history.isError) ||
    (by === 'ACCOUNT' && groups.isLoading);
  // Nothing is drawn before the colours are known, so a line never changes colour under the eye.
  const shown = pending ? undefined : data;
  const colors = useMemo(
    () =>
      seriesColors(data?.series ?? [], chosenGroupColors(groups.data ?? new Map()), theme, plate),
    [data, groups.data, theme, plate],
  );
  const rows = shown && holdings ? historyRows(shown, holdings, colors) : null;
  const assetCode = shown?.assetCode ?? null;
  const plotted = shown?.series.some((series) => series.values.some((value) => value !== null));

  function toggle(key: string) {
    setHidden((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  return (
    <section
      aria-busy={pending || history.isPlaceholderData}
      aria-labelledby={titleId}
      className={`card ${styles.card}`}
    >
      {pending && holdings !== null ? (
        <SkeletonStatus>{t('investments.history.loading')}</SkeletonStatus>
      ) : null}
      <div className={styles.header}>
        <h3 id={titleId}>
          {t(
            by === 'ACCOUNT'
              ? 'investments.history.titleByAccount'
              : 'investments.history.titleByAsset',
          )}
        </h3>
        <ChartPeriodControl
          disabled={pending}
          label={t('investments.history.period')}
          onChange={setPeriod}
          periods={HOLDINGS_HISTORY_PERIODS}
          value={period}
        />
      </div>
      {history.isError && data === undefined ? (
        <div role="alert">
          <p>{t('investments.history.error')}</p>
          <button className="secondary-action" onClick={() => void history.refetch()} type="button">
            {t('actions.retry')}
          </button>
        </div>
      ) : shown?.reason === 'MIXED_ASSETS' ? (
        <p role="status">{t('investments.history.mixedAssets')}</p>
      ) : shown && (shown.series.length === 0 || shown.dates.length === 0) ? (
        <p role="status">{t('investments.history.empty')}</p>
      ) : (
        <>
          {shown === undefined ? (
            <CurveChartSkeleton />
          ) : plotted ? (
            <HoldingsHistoryChart
              assetCode={assetCode}
              by={by}
              colors={colors}
              hidden={hidden}
              highlightedKey={highlighted}
              history={shown}
            />
          ) : (
            <p role="status">{t('investments.history.nothingToPlot')}</p>
          )}
          {shown?.truncated ? (
            <p className={styles.notice} role="status">
              {t('investments.history.truncated')}
            </p>
          ) : null}
          <HoldingsHistoryLegend
            assetCode={assetCode}
            hidden={hidden}
            onHighlight={setHighlighted}
            onToggle={toggle}
            rows={rows}
          />
          <Disclosure
            disabled={shown === undefined}
            meta={
              shown ? t('investments.history.tableCount', { count: shown.dates.length }) : undefined
            }
            onToggle={setTableOpen}
            open={tableOpen}
            title={t('investments.history.viewTable')}
          >
            <HoldingsHistoryTable assetCode={assetCode} colors={colors} history={shown ?? null} />
          </Disclosure>
        </>
      )}
    </section>
  );
}
