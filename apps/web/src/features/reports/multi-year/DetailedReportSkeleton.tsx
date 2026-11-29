import type { MultiYearReport } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { SkeletonBlock, SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { Disclosure } from '@/components/ui/disclosure/Disclosure';
import { Icon } from '@/components/ui/icon/Icon';
import { FlowSummary } from '@/features/reports/annual/flow-summary/FlowSummary';
import { MULTI_YEAR_DETAILED_AGGREGATE_ROW_IDS } from './multiYearDetailedAggregate';
import { ColumnHeader } from '@/features/reports/annual/ColumnHeader';
import cardStyles from '@/features/reports/annual/AnnualMonthCards.module.css';
import tableStyles from '@/features/reports/annual/AnnualReportTable.module.css';
import localStyles from './ContinuousDetailedReport.module.css';
import styles from './DetailedAnnualReports.module.css';
import skeletonStyles from './MultiYearSkeleton.module.css';

const noop = () => undefined;

/** The column set is the user's own choice: four placeholders stand for it until it is known. */
const PENDING_COLUMNS = 4;

/** Years drawn when the range is not known yet (first visit, before the bounds answer). */
const PENDING_YEARS = 3;

interface DetailedReportSkeletonProps {
  caption: string | null;
  columns: MultiYearReport['columns'] | null;
  years: readonly number[] | null;
  /** False inside a skeleton that already announces the loading. */
  announce?: boolean;
}

function Cell() {
  return <SkeletonBlock className={skeletonStyles.cell} />;
}

/**
 * Mirrors ContinuousDetailedReport element for element while the reports load: whatever is already
 * known (caption, year labels, selected columns) is real, the rest pending.
 */
export function DetailedReportSkeleton({
  announce = true,
  caption,
  columns,
  years,
}: DetailedReportSkeletonProps) {
  const { t } = useTranslation();
  const cells =
    columns?.map((column) => ({ column, key: column.id })) ??
    Array.from({ length: PENDING_COLUMNS }, (_, index) => ({ column: null, key: String(index) }));
  const rows =
    years?.map((year) => ({ year, key: String(year) })) ??
    Array.from({ length: PENDING_YEARS }, (_, index) => ({ year: null, key: String(index) }));
  const heading = (column: MultiYearReport['columns'][number] | null) =>
    column ? <ColumnHeader column={column} /> : <Cell />;

  return (
    <div
      aria-busy={announce || undefined}
      className={styles.reports}
      data-testid={announce ? 'detailed-reports-skeleton' : undefined}
    >
      {announce ? <SkeletonStatus>{t('reports.loading')}</SkeletonStatus> : null}
      <div className={localStyles.report}>
        <section
          aria-labelledby={caption === null ? undefined : 'detailed-multi-year-skeleton-title'}
          className={`card ${tableStyles.wrap}`}
        >
          <header className="sr-only">
            <h2 className={tableStyles.title} id="detailed-multi-year-skeleton-title">
              {caption ?? <Cell />}
            </h2>
          </header>
          <div className={`${tableStyles.scroll} ${localStyles.verticalScroll}`}>
            <table aria-hidden="true" className={tableStyles.table}>
              <thead>
                <tr>
                  <th scope="col">{t('reports.annual.month')}</th>
                  {cells.map(({ column, key }) => (
                    <th key={key} scope="col">
                      {heading(column)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ year, key }) => (
                  <tr className={localStyles.yearRow} key={key}>
                    <th scope="row">
                      {year === null ? (
                        <Cell />
                      ) : (
                        <span className={localStyles.yearToggle}>
                          <span aria-hidden="true" className={localStyles.chevron}>
                            <Icon name="chevron-right" size={14} />
                          </span>
                          {year}
                        </span>
                      )}
                    </th>
                    {cells.map((cell) => (
                      <td key={cell.key}>
                        <Cell />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                {MULTI_YEAR_DETAILED_AGGREGATE_ROW_IDS.map((rowId) => (
                  <tr key={rowId}>
                    <th scope="row">{t(`reports.annual.summary.${rowId}`)}</th>
                    {cells.map((cell) => (
                      <td key={cell.key}>
                        <Cell />
                      </td>
                    ))}
                  </tr>
                ))}
              </tfoot>
            </table>
          </div>
        </section>
        <ul aria-hidden="true" className={cardStyles.list}>
          {rows.map(({ year, key }) => (
            <li className={`card ${cardStyles.card} ${cardStyles.collapsible}`} key={key}>
              <Disclosure
                meta={<FlowSummary expenses={<Cell />} income={<Cell />} />}
                onToggle={noop}
                open={false}
                spread
                title={<h3>{year ?? <Cell />}</h3>}
              >
                <dl>
                  {cells.map(({ column, key: cellKey }) => (
                    <div key={cellKey}>
                      <dt>{heading(column)}</dt>
                      <dd>
                        <Cell />
                      </dd>
                    </div>
                  ))}
                </dl>
              </Disclosure>
            </li>
          ))}
        </ul>
        <ul aria-hidden="true" className={cardStyles.list}>
          <li className={`card ${cardStyles.card}`}>
            <h3>{t('reports.multiYear.detailedSummaryCard')}</h3>
          </li>
          {MULTI_YEAR_DETAILED_AGGREGATE_ROW_IDS.map((rowId) => (
            <li className={`card ${cardStyles.card} ${cardStyles.collapsible}`} key={rowId}>
              <Disclosure
                meta={<FlowSummary expenses={<Cell />} income={<Cell />} />}
                onToggle={noop}
                open={false}
                spread
                title={<h3>{t(`reports.annual.summary.${rowId}`)}</h3>}
              >
                <dl />
              </Disclosure>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
