import { MonthLink } from '@/features/reports/annual/month-link/MonthLink';
import type { AnnualReport } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { GoalEvaluationsError } from '@/features/goals/goal-mark/GoalEvaluationsError';
import { marksFor } from '@/features/goals/goal-mark/goalMarks';
import { useGoalMarks } from '@/features/reports/useGoalMarks';
import {
  SUMMARY_ROW_IDS,
  groupStartIds,
  summaryFigure,
  withoutLeadingEmptyMonths,
} from './annualColumns';
import { ColumnHeader } from './ColumnHeader';
import { MonthCell } from './month-cell/MonthCell';
import { SummaryFigure } from './summary-figure/SummaryFigure';
import { isEmptyState } from './annualRowLabels';
import styles from './AnnualReportTable.module.css';
import { monthName } from '@/lib/monthLabel';

interface AnnualReportTableProps {
  onExplain: (columnId: string) => void;
  titleId?: string;
  report: AnnualReport;
}

export function AnnualReportTable({
  onExplain,
  report,
  titleId = 'annual-table-title',
}: AnnualReportTableProps) {
  const { t, i18n } = useTranslation();
  const rows = withoutLeadingEmptyMonths(report.rows);
  const starts = groupStartIds(report.columns);
  const edge = (id: string) => (starts.has(id) ? styles.groupStart : undefined);
  // Monthly goals mark the month rows, yearly goals the total row. Cells stay as they are until
  // the evaluations arrive, and when they fail.
  const goals = useGoalMarks({
    from: `${report.year}-01`,
    to: `${report.year}-12`,
    granularity: 'BOTH',
  });

  return (
    <>
      <section aria-labelledby={titleId} className={`card ${styles.wrap}`}>
        <header className="sr-only">
          <h2 className={styles.title} id={titleId}>
            {t('reports.annual.caption', { year: report.year })}
          </h2>
        </header>
        <div className={styles.scroll}>
          <table aria-labelledby={titleId} className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t('reports.annual.month')}</th>
                {report.columns.map((column) => (
                  <th className={edge(column.id)} key={column.id} scope="col">
                    <ColumnHeader column={column} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr className={isEmptyState(row.state) ? styles.dimmed : undefined} key={row.month}>
                  <th scope="row">
                    <MonthLink month={row.month}>{monthName(row.month, i18n.language)}</MonthLink>
                  </th>
                  {report.columns.map((column) => {
                    const cell = row.cells[column.id];
                    const marks = marksFor(goals.evaluations?.months, row.month, column.id);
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
              ))}
            </tbody>
            <tfoot>
              {SUMMARY_ROW_IDS.map((rowId) => (
                <tr key={rowId}>
                  <th scope="row">{t(`reports.annual.summary.${rowId}`)}</th>
                  {report.columns.map((column) => {
                    const aggregate = report.aggregates[column.id];
                    if (!aggregate) return <td className={edge(column.id)} key={column.id} />;
                    const figure = summaryFigure(aggregate, rowId);
                    const marks =
                      rowId === 'total'
                        ? marksFor(goals.evaluations?.years, String(report.year), column.id)
                        : [];
                    return (
                      <td className={edge(column.id)} key={column.id}>
                        <SummaryFigure
                          column={column}
                          figure={figure}
                          marks={marks}
                          onExplain={onExplain}
                          period={String(report.year)}
                          rowId={rowId}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tfoot>
          </table>
        </div>
        {goals.failed ? <GoalEvaluationsError onRetry={goals.retry} /> : null}
      </section>
    </>
  );
}
