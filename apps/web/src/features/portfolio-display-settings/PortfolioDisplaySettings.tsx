import type { InterfacePreferences } from '@cadran/api-client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InlineError } from '@/components/ui/inline-error/InlineError';
import { SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { useSession } from '@/features/auth/useSession';
import { useWorkspaceAccounts } from '@/features/portfolio/performance/performance-tab/performance-columns/useWorkspaceAccounts';
import { valuedByPortfolio } from '@/features/portfolio/portfolioAccountHref';
import { AccountColumnsRow } from './AccountColumnsRow';
import { PerformanceColumnsModal } from './PerformanceColumnsModal';
import styles from './PortfolioDisplaySettings.module.css';

interface PortfolioDisplaySettingsProps {
  /** `null` while the preferences load. */
  preferences: InterfacePreferences | null;
  onChange: (
    patch: (current: InterfacePreferences) => Pick<InterfacePreferences, 'performanceColumns'>,
  ) => Promise<void>;
}

const LOADING_ROWS = [0, 1];

/** The performance columns of every investment account, shared with each table's column button. */
export function PortfolioDisplaySettings({ preferences, onChange }: PortfolioDisplaySettingsProps) {
  const { t } = useTranslation();
  const accounts = useWorkspaceAccounts();
  const session = useSession();
  const [editing, setEditing] = useState<string | null>(null);
  const readOnly = session.data !== undefined && session.data.workspace?.role !== 'OWNER';

  if (!accounts.data && accounts.isError) {
    return (
      <InlineError
        message={t('settings.interface.portfolio.error')}
        onRetry={() => void accounts.refetch()}
      />
    );
  }

  const investments = accounts.data?.filter(
    (account) => valuedByPortfolio(account) && account.status !== 'ARCHIVED',
  );
  if (investments?.length === 0) {
    return <p className={styles.empty}>{t('settings.interface.portfolio.empty')}</p>;
  }
  const edited = investments?.find((account) => account.id === editing);

  return (
    <>
      {/* While the preferences load, the page announces the loading once. */}
      {investments || preferences === null ? null : (
        <SkeletonStatus>{t('settings.interface.portfolio.loading')}</SkeletonStatus>
      )}
      <ul aria-busy={!investments || undefined} className={styles.accounts}>
        {investments
          ? investments.map((account) => (
              <AccountColumnsRow
                columns={preferences?.performanceColumns[account.id]}
                key={account.id}
                label={account.label}
                loaded={preferences !== null}
                onEdit={readOnly ? undefined : () => setEditing(account.id)}
              />
            ))
          : LOADING_ROWS.map((row) => (
              <AccountColumnsRow
                key={row}
                label={null}
                loaded={false}
                onEdit={readOnly ? undefined : () => undefined}
              />
            ))}
      </ul>
      {edited && preferences ? (
        <PerformanceColumnsModal
          account={edited}
          accountIds={accounts.data?.map((account) => account.id)}
          close={() => setEditing(null)}
          columns={preferences.performanceColumns[edited.id]}
          onChange={onChange}
        />
      ) : null}
    </>
  );
}
