import type { Holdings } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import {
  HoldingsWarnings,
  holdingsWarningMessages,
} from '@/features/investments/holdings-warnings/HoldingsWarnings';
import styles from './HoldingsAlerts.module.css';

/**
 * The warnings of the read in one closed disclosure with their count. The bound of the aggregation
 * stays outside it: it changes what the totals cover.
 */
export function HoldingsAlerts({
  holdings,
  showWarnings = true,
}: {
  holdings: Holdings;
  /** Off where the read has no totals: its warnings qualify nothing then. */
  showWarnings?: boolean;
}) {
  const { t } = useTranslation();
  const others = showWarnings
    ? holdingsWarningMessages(holdings, t).filter(({ code }) => code !== 'TRUNCATED_ACCOUNTS')
    : [];

  return (
    <>
      {showWarnings ? <HoldingsWarnings holdings={holdings} part="truncation" /> : null}
      {others.length === 0 ? null : (
        <details className={styles.alerts}>
          <summary>{t('investments.alerts.summary', { count: others.length })}</summary>
          <HoldingsWarnings holdings={holdings} part="others" />
        </details>
      )}
    </>
  );
}
