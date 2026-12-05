import { QueryState } from '@/components/ui/query-state/QueryState';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoldingsView } from './HoldingsView';
import { InvestmentsHeader } from './InvestmentsHeader';
import { InvestmentsPageSkeleton } from './InvestmentsPageSkeleton';
import { parseHoldingsView, useHoldings, type HoldingsViewMode } from './useHoldings';
import styles from './InvestmentsPage.module.css';

function readView(): HoldingsViewMode {
  return parseHoldingsView(new URLSearchParams(window.location.search).get('view'));
}

/** The value over time of the portfolio accounts or instruments, with their current figures. */
export function InvestmentsPage() {
  const { t } = useTranslation();
  const [view, setView] = useState<HoldingsViewMode>(readView);
  const holdings = useHoldings();

  useEffect(() => {
    function applyUrlView() {
      if (window.location.pathname !== '/investments') return;
      setView(readView());
    }
    window.addEventListener('popstate', applyUrlView);
    return () => window.removeEventListener('popstate', applyUrlView);
  }, []);

  const changeView = useCallback((next: HoldingsViewMode) => {
    const url = new URL(window.location.href);
    if (next === 'asset') url.searchParams.set('view', 'asset');
    else url.searchParams.delete('view');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    setView(next);
  }, []);

  return (
    <div className={styles.page}>
      <InvestmentsHeader path="/investments" />
      {holdings.data === undefined && holdings.isError ? (
        <QueryState
          kind="error"
          title={t('investments.error.title')}
          onRetry={() => void holdings.refetch()}
          headingLevel={3}
        />
      ) : holdings.data === undefined ? (
        <InvestmentsPageSkeleton view={view} status={t('investments.loading')} />
      ) : (
        <div className={styles.content}>
          <HoldingsView holdings={holdings.data} onViewChange={changeView} view={view} />
        </div>
      )}
    </div>
  );
}
