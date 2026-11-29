import { useTranslation } from 'react-i18next';
import { shortMonthYearLabel } from '@/lib/monthLabel';

/** The months an annual explanation covers, January to December of the year. */
export function ColumnPeriodFacts({ year }: { year: number }) {
  const { i18n, t } = useTranslation();

  return (
    <>
      <dt>{t('reports.period')}</dt>
      <dd>
        <time dateTime={`${year}-01`}>{shortMonthYearLabel(`${year}-01`, i18n.language)}</time>
        {' - '}
        <time dateTime={`${year}-12`}>{shortMonthYearLabel(`${year}-12`, i18n.language)}</time>
      </dd>
    </>
  );
}
