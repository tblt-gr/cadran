import type { AnnualColumn } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';

/**
 * The formula, aggregation rule and scope of a column, as terms of the enclosing `dl`. All three
 * are known from the loaded report, so the pending explanation draws them as they are. Texts are
 * chosen by key; the server sentence is the fallback.
 */
export function ColumnDefinitionFacts({ column }: { column: AnnualColumn }) {
  const { t } = useTranslation();
  const [type, reference] = column.id.split(':', 2);
  const fixed = reference === undefined;

  return (
    <>
      <dt>{t('reports.formula')}</dt>
      <dd>
        {t(fixed ? `reports.formulas.${type}` : `reports.columnFormulas.${type}`, {
          defaultValue: column.formula,
        })}
      </dd>
      <dt>{t('reports.annual.aggregationRule')}</dt>
      <dd>{t(`reports.annual.formulas.${column.kind}`)}</dd>
      <dt>{t('reports.scope')}</dt>
      <dd>{t(`reports.scopes.${type}`, { defaultValue: column.scope })}</dd>
    </>
  );
}
