import { QueryState } from '@/components/ui/query-state/QueryState';
import { listProducts } from '@cadran/api-client';
import { useIncrementalList } from '@/hooks/incremental-list/useIncrementalList';
import { IncrementalList } from '@/components/ui/incremental-list/IncrementalList';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsTabs } from '@/components/layout/settings-tabs/SettingsTabs';
import { CatalogFilters } from './catalog-filters/CatalogFilters';
import { ProductCatalogTable } from './product-catalog-table/ProductCatalogTable';
import { ProductCatalogPageSkeleton } from './ProductCatalogPageSkeleton';
import { ProductRequestError, productRequestError } from './catalogError';
import { formatCalendarDay } from '@/lib/decimal';
import styles from './ProductCatalogPage.module.css';
import { useWorkspaceToday } from '@/features/auth/useWorkspaceToday';

const PAGE_SIZE = 25;

/**
 * The system product catalogue, read on a business date.
 *
 * Every regulatory figure on this page comes from the API with its effective
 * period, its verification state and its official source. Nothing here computes
 * a financial value, and nothing substitutes a zero for a value the catalogue
 * cannot vouch for on the chosen date.
 */
export function ProductCatalogPage() {
  const { i18n, t } = useTranslation();
  const today = useWorkspaceToday();
  const [asOf, setAsOf] = useState(today);

  const catalogue = useIncrementalList({
    queryKey: ['products', asOf],
    request: async ({ signal, page, revision }) => {
      const result = await listProducts({
        headers: { 'X-List-Revision': revision },
        query: { asOf, page, pageSize: PAGE_SIZE },
        signal,
      });
      return result;
    },
    requestError: productRequestError,
  });

  const unauthorized =
    catalogue.error instanceof ProductRequestError && catalogue.error.kind === 'unauthorized';
  const items = catalogue.data?.items ?? [];
  function chooseBusinessDate(value: string) {
    setAsOf(value);
  }

  return (
    <div className={styles.page}>
      <SettingsTabs path="/parameters/catalog" />
      <CatalogFilters
        asOf={asOf}
        disabled={catalogue.isPending && catalogue.data === undefined}
        onChange={chooseBusinessDate}
        today={today}
      />

      {catalogue.isPending && catalogue.data === undefined ? (
        <ProductCatalogPageSkeleton asOf={asOf} status={t('catalog.loading')} />
      ) : catalogue.isError && !catalogue.data ? (
        <QueryState
          kind={unauthorized ? 'unauthorized' : 'error'}
          title={t(unauthorized ? 'catalog.unauthorized.title' : 'catalog.error.title')}
          description={t(
            unauthorized ? 'catalog.unauthorized.description' : 'catalog.error.description',
          )}
          onRetry={() => void catalogue.refetch()}
        />
      ) : items.length === 0 ? (
        <QueryState
          kind="empty"
          title={t('catalog.empty.title')}
          description={t('catalog.empty.description')}
        />
      ) : (
        <>
          <p className={styles.resolved} role="status">
            {t('catalog.resolvedOn', { date: formatCalendarDay(asOf, i18n.language) })}
          </p>
          <IncrementalList items={items} query={catalogue}>
            {(visibleItems) => <ProductCatalogTable products={visibleItems} />}
          </IncrementalList>
        </>
      )}
    </div>
  );
}
