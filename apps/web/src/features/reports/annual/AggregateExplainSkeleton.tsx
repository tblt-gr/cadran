import type { AnnualColumn } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { SkeletonBlock, SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import styles from './AggregateExplainModal.module.css';
import { ColumnDefinitionFacts } from './ColumnDefinitionFacts';
import { ColumnPeriodFacts } from './ColumnPeriodFacts';
import { monthName } from '@/lib/monthLabel';

const MONTHS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'));

/** Mirrors the loaded explanation element for element: labels and months real, figures pending. */
export function AggregateExplainSkeleton({ column, year }: { column: AnnualColumn; year: number }) {
  const { i18n, t } = useTranslation();

  return (
    <div aria-busy="true" className={styles.body} data-testid="aggregate-explain-skeleton">
      <SkeletonStatus>{t('reports.explanationLoading')}</SkeletonStatus>
      <table aria-hidden="true" className={styles.months}>
        <caption>{t('reports.annual.explainMonths')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('reports.annual.month')}</th>
            <th scope="col">{t('reports.value')}</th>
            <th scope="col">{t('reports.annual.counted')}</th>
          </tr>
        </thead>
        <tbody>
          {MONTHS.map((month) => (
            <tr key={month}>
              <th scope="row">{monthName(`${year}-${month}`, i18n.language)}</th>
              <td>
                <SkeletonBlock className={styles.skeletonValue} />
              </td>
              <td>
                <SkeletonBlock className={styles.skeletonValue} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className={styles.facts}>
        <ColumnDefinitionFacts column={column} />
        <ColumnPeriodFacts year={year} />
        <dt>{t('reports.quality')}</dt>
        <dd>
          <SkeletonBlock className={styles.skeletonValue} />
        </dd>
        <dt>{t('reports.annual.policy')}</dt>
        <dd>
          <SkeletonBlock className={styles.skeletonValue} />
        </dd>
      </dl>
    </div>
  );
}
