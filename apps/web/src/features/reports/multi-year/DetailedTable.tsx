import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { GoalMark, GoalMarkedValue } from '@/features/goals/goal-mark/GoalMark';
import { isEmptyState } from '@/features/reports/annual/annualRowLabels';
import { groupStartIds, withoutLeadingEmptyMonths } from '@/features/reports/annual/annualColumns';
import { ColumnHeader } from '@/features/reports/annual/ColumnHeader';
import { MonthLink } from '@/features/reports/annual/month-link/MonthLink';
import { MonthCell } from '@/features/reports/annual/month-cell/MonthCell';
import { SummaryFigure } from '@/features/reports/annual/summary-figure/SummaryFigure';
import tableStyles from '@/features/reports/annual/AnnualReportTable.module.css';
import localStyles from './ContinuousDetailedReport.module.css';
import type { DetailedReportViewProps } from './detailedReportProps';
import { MultiYearCellValue } from './MultiYearCellValue';
import {
  MULTI_YEAR_DETAILED_AGGREGATE_ROW_IDS,
  multiYearDetailedAggregateFigure,
} from './multiYearDetailedAggregate';
import { YearNotes } from './YearNotes';
import { YearToggle } from './YearToggle';
import { monthName } from '@/lib/monthLabel';

interface DetailedTableProps extends DetailedReportViewProps {
  /** Rendered last inside the card, under the table. */
  footer?: ReactNode;
}

/** The chronology as one table: a row per year, its months beneath when the year is open. */
export function DetailedTable({
  annualReports,
  columns,
  footer,
  marksOf,
  onExplain,
  onToggleYear,
  opened,
  report,
  showChanges,
}: DetailedTableProps) {
  const { t, i18n } = useTranslation();
  const starts = groupStartIds(columns);
  const edge = (id: string) => (starts.has(id) ? tableStyles.groupStart : undefined);
  const titleId = 'detailed-multi-year-table';

  return (
    <section aria-labelledby={titleId} className={`card ${tableStyles.wrap}`}>
      <header className="sr-only">
        <h2 className={tableStyles.title} id={titleId}>
          {t('reports.multiYear.detailedCaption', { from: report.from, to: report.to })}
        </h2>
      </header>
      <div
        aria-label={t('reports.multiYear.detailedCaption', { from: report.from, to: report.to })}
        className={`${tableStyles.scroll} ${localStyles.verticalScroll}`}
        role="region"
        tabIndex={0}
      >
        <table aria-labelledby={titleId} className={tableStyles.table}>
          <thead>
            <tr>
              <th scope="col">{t('reports.annual.month')}</th>
              {columns.map((column) => (
                <th className={edge(column.id)} key={column.id} scope="col">
                  <ColumnHeader column={column} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {annualReports.map((annualReport, groupIndex) => {
              const year = report.years[groupIndex];
              const label = year?.year ?? annualReport.year;
              const open = opened.has(label);
              const months =
                groupIndex === 0 ? withoutLeadingEmptyMonths(annualReport.rows) : annualReport.rows;
              return (
                <Fragment key={label}>
                  <tr className={localStyles.yearRow}>
                    <th scope="row">
                      <YearToggle label={label} onToggle={onToggleYear} open={open} />
                      {year ? <YearNotes year={year} /> : null}
                    </th>
                    {columns.map((column) => {
                      const cell = year?.cells[column.id];
                      const marks = marksOf('years', String(label), column.id);
                      return (
                        <td className={edge(column.id)} key={column.id}>
                          {cell ? (
                            <>
                              <GoalMarkedValue items={marks}>
                                <MultiYearCellValue
                                  assetCode={column.assetCode}
                                  cell={cell}
                                  kind={column.kind}
                                  showChange={showChanges}
                                />
                              </GoalMarkedValue>
                              <GoalMark items={marks} period={String(label)} />
                            </>
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                  {open
                    ? months.map((row) => {
                        const isYearBoundary = row.month.endsWith('-12');
                        return (
                          <tr
                            className={[
                              isEmptyState(row.state) ? tableStyles.dimmed : '',
                              isYearBoundary ? localStyles.yearBoundary : '',
                            ]
                              .filter(Boolean)
                              .join(' ')}
                            key={`${annualReport.year}-${row.month}`}
                          >
                            <th scope="row">
                              <MonthLink month={row.month}>
                                {monthName(row.month, i18n.language)} {annualReport.year}
                              </MonthLink>
                            </th>
                            {columns.map((column) => {
                              const cell = row.cells[column.id];
                              const marks = marksOf('months', row.month, column.id);
                              return (
                                <td className={edge(column.id)} key={column.id}>
                                  <MonthCell
                                    cell={cell}
                                    column={column}
                                    marks={marks}
                                    month={row.month}
                                    state={row.state}
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    : null}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            {MULTI_YEAR_DETAILED_AGGREGATE_ROW_IDS.map((rowId) => (
              <tr key={rowId}>
                <th scope="row">{t(`reports.annual.summary.${rowId}`)}</th>
                {columns.map((column) => {
                  const aggregate = report.detailedPeriod[column.id];
                  if (!aggregate) return <td className={edge(column.id)} key={column.id} />;
                  const figure = multiYearDetailedAggregateFigure(aggregate, rowId);
                  return (
                    <td className={edge(column.id)} key={column.id}>
                      <SummaryFigure
                        column={column}
                        figure={figure}
                        marks={[]}
                        onExplain={onExplain}
                        period={`${report.from}-${report.to}`}
                        rowId={rowId}
                        showYear
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tfoot>
        </table>
      </div>
      {footer}
    </section>
  );
}
