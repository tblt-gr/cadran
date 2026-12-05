import type { Holdings } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { HoldingsAllocationCard } from './holdings-allocation/HoldingsAllocationCard';
import { HoldingsSummary } from './holdings-summary/HoldingsSummary';
import { HoldingsAlerts } from './holdings-alerts/HoldingsAlerts';
import { HoldingsCoverage } from './holdings-coverage/HoldingsCoverage';
import { isNoInvestmentAccount } from './holdingsFormat';
import { HoldingsHistoryCard } from './holdings-history/HoldingsHistoryCard';
import { UnsplitAccountsNotice } from './unsplit-accounts-notice/UnsplitAccountsNotice';
import { SegmentedControl } from '@/components/ui/segmented-control/SegmentedControl';
import type { HoldingsViewMode } from './useHoldings';
import { handleClientNavigation } from '@/hooks/use-client-navigation';
import styles from './InvestmentsPage.module.css';

interface HoldingsViewProps {
  /** Null while the read is pending: the same layout with its values as blocks. */
  holdings: Holdings | null;
  view: HoldingsViewMode;
  onViewChange: (view: HoldingsViewMode) => void;
}

/** Summary, allocation and value history of the positions, or the reason there is nothing to list. */
export function HoldingsView({ holdings, view, onViewChange }: HoldingsViewProps) {
  const { t } = useTranslation();

  const byAccount = view === 'account';
  // An account without a retained valuation has nothing to read: it is listed apart, not as a row of dashes.
  const valued = holdings?.accounts.filter((account) => account.securitiesValue !== null) ?? [];
  const unvalued = holdings?.accounts.filter((account) => account.securitiesValue === null) ?? [];
  const viewControl = (
    <div className={styles.viewSwitch}>
      <SegmentedControl
        disabled={!holdings}
        label={t('investments.view.label')}
        onChange={onViewChange}
        options={[
          { value: 'account', label: t('investments.view.account') },
          { value: 'asset', label: t('investments.view.asset') },
        ]}
        value={view}
      />
    </div>
  );
  // With no account at all there is nothing to switch between: only the reason and the way out.
  const noAccount = holdings !== null && isNoInvestmentAccount(holdings);
  if (holdings && holdings.items.length === 0 && (holdings.accounts.length === 0 || noAccount)) {
    const hasTotals = holdings.totals.securitiesValue !== null;
    return (
      <>
        {holdings.unsplitAccounts.length === 0 ? (
          <section className={`card ${styles.empty}`}>
            <h3>{t(noAccount ? 'investments.empty.noAccount' : 'investments.empty.noPosition')}</h3>
            {noAccount ? (
              <a
                className="primary-action"
                href="/accounts"
                onClick={(event) => handleClientNavigation(event, '/accounts')}
              >
                {t('investments.empty.addAccount')}
              </a>
            ) : null}
          </section>
        ) : (
          <UnsplitAccountsNotice accounts={holdings.unsplitAccounts} />
        )}
        {hasTotals ? <HoldingsSummary holdings={holdings} /> : null}
        <HoldingsAlerts holdings={holdings} showWarnings={hasTotals} />
        {hasTotals ? (
          <div className={styles.grid}>
            <HoldingsAllocationCard holdings={holdings} />
          </div>
        ) : null}
      </>
    );
  }

  // Accounts but no instrument line: the by-asset view keeps the same page and swaps the chart for
  // the reason, so the switch never moves between the two views. Accounts valued as a total are that
  // reason when there are any, and stay explained under the chart once there are lines.
  const noLine = holdings !== null && holdings.items.length === 0;
  const unsplit = holdings?.unsplitAccounts ?? [];
  const charted = byAccount
    ? !(holdings && valued.length === 0 && unvalued.length > 0)
    : !(noLine && unsplit.length === 0);
  return (
    <>
      <HoldingsSummary holdings={holdings} />
      {holdings ? <HoldingsAlerts holdings={holdings} /> : null}
      {holdings && byAccount ? (
        <HoldingsCoverage total={holdings.accounts.length} unvalued={unvalued} />
      ) : null}
      <div className={styles.grid}>
        <HoldingsAllocationCard holdings={holdings} />
      </div>
      {viewControl}
      {/* One place in both views: the period and the open table survive the switch. */}
      {charted ? (
        <HoldingsHistoryCard holdings={holdings} view={view} />
      ) : byAccount ? null : (
        <section className={`card ${styles.empty}`}>
          <h3>{t('investments.empty.noPosition')}</h3>
        </section>
      )}
      {!byAccount && charted ? <UnsplitAccountsNotice accounts={unsplit} /> : null}
    </>
  );
}
