import type { PortfolioAnnualPerformance } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { SkeletonBlock, SkeletonTableRows } from '@/components/ui/skeleton/Skeleton';
import { FigureCell } from '@/features/portfolio/performance/performance-tab/figure-cell/FigureCell';
import type { ExplainTarget } from '@/features/portfolio/performance/performance-tab/explainTarget';
import {
  lineColumns,
  type LineContext,
} from '@/features/portfolio/performance/performance-tab/lineColumns';
import {
  anchorsTitle,
  emptyMonthKey,
} from '@/features/portfolio/performance/performance-tab/monthLabels';
import styles from './PerformanceMonthTable.module.css';
import { monthName } from '@/lib/monthLabel';

/**
 * The twelve months and the year line, at least 768 px wide. It is also the accessible equivalent
 * of the curve. `null` renders the loading layout: real headers, every value a block.
 */
export function PerformanceMonthTable({
  annual,
  year,
  onExplain,
  selected,
}: {
  selected?: readonly string[];
  annual: PortfolioAnnualPerformance | null;
  year?: number;
  onExplain: (target: ExplainTarget) => void;
}) {
  const { t, i18n } = useTranslation();
  const columns = lineColumns.filter((column) => !selected || selected.includes(column.id));
  const shownYear = annual?.year ?? year;
  const base = {
    accountId: annual?.accountId ?? '',
    assetCode: annual?.assetCode ?? '',
    residual: null,
  };
  const monthContext: LineContext = { ...base, t, locale: i18n.language, kind: 'month' };
  const yearContext: LineContext = { ...base, t, locale: i18n.language, kind: 'year' };
  const month = (line: { month: string }) => monthName(line.month, i18n.language);

  return (
    <div
      className={styles.scroll}
      data-testid="performance-scroll"
      role="region"
      aria-label={t('portfolio.performance.months.perMonth')}
      tabIndex={0}
    >
      <table aria-label={t('portfolio.performance.months.perMonth')} className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{t('portfolio.performance.months.column')}</th>
            {columns.map((column) => (
              <th key={column.id} scope="col">
                {t(column.label)}
              </th>
            ))}
          </tr>
        </thead>
        {annual ? (
          <tbody>
            {annual.months.map((line) =>
              !('startValue' in line) ? (
                <tr className={styles.greyed} data-status={line.status} key={line.month}>
                  <th scope="row">{month(line)}</th>
                  {columns.map((column) => (
                    <td key={column.id}>
                      <EmptyValue label={t(emptyMonthKey[line.status])} />
                    </td>
                  ))}
                </tr>
              ) : (
                <tr data-status={line.status} key={line.month}>
                  <th scope="row">
                    <span title={anchorsTitle(line.from, line.to, t)}>{month(line)}</span>
                  </th>
                  {columns.map((column) => {
                    const content = column.render(line, monthContext);
                    return (
                      <td key={column.id}>
                        {column.figure ? (
                          <FigureCell
                            figure={column.figure}
                            onExplain={() =>
                              onExplain({
                                kind: 'month',
                                month: line.month,
                                figure: column.figure!,
                              })
                            }
                            scope={month(line)}
                          >
                            {content}
                          </FigureCell>
                        ) : (
                          content
                        )}
                      </td>
                    );
                  })}
                </tr>
              ),
            )}
          </tbody>
        ) : (
          <SkeletonTableRows columns={columns.length + 1} rows={12} />
        )}
        <tfoot>
          <tr>
            <th scope="row">{t('portfolio.performance.months.year', { year: shownYear })}</th>
            {columns.map((column) => (
              <td key={column.id}>
                {!annual ? (
                  <SkeletonBlock className={styles.footSkeleton} />
                ) : column.figure ? (
                  <FigureCell
                    figure={column.figure}
                    onExplain={() => onExplain({ kind: 'year', figure: column.figure! })}
                    scope={t('portfolio.performance.months.yearScope', { year: annual.year })}
                  >
                    {column.render(annual.yearTotal, yearContext)}
                  </FigureCell>
                ) : (
                  column.render(annual.yearTotal, yearContext)
                )}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
