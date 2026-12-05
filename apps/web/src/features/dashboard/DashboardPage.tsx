import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { EmergencyFundCardSkeleton } from '@/features/goals/emergency-fund/EmergencyFundCardSkeleton';
import {
  useInterfacePreferences,
  useShownInterfacePreferences,
} from '@/features/settings/interface/useInterfacePreferences';
import { lazyComponent } from '@/lib/lazyComponent';
import { AllocationPanel } from './allocation-panel/AllocationPanel';
import { DashboardState } from './dashboard-state/DashboardState';
import { DashboardMetrics } from './metrics/DashboardMetrics';
import {
  closeMissingValuations,
  useMissingValuationsOpen,
} from './missing-valuations/missingValuationsDialog';
import { useNetWorthPeriod } from './net-worth-period/useNetWorthPeriod';
import { NetWorthCard } from './net-worth-card/NetWorthCard';
import { DashboardPageSkeleton } from './DashboardPageSkeleton';
import { netWorthErrorKind } from './net-worth/netWorthError';
import { useNetWorth, useNetWorthHistory } from './net-worth/useNetWorth';
import styles from './DashboardPage.module.css';

// Loaded on demand: the card and its policy and explanation modals stay out of the dashboard chunk.
const EmergencyFundCard = lazyComponent(
  () => import('@/features/goals/emergency-fund/EmergencyFundCard'),
  'EmergencyFundCard',
);
const MissingValuationsModal = lazyComponent(
  () => import('./missing-valuations/MissingValuationsModal'),
  'MissingValuationsModal',
);

export function DashboardPage({ apiVersion }: { apiVersion?: string }) {
  const { t } = useTranslation();
  const netWorth = useNetWorth();
  const preferences = useShownInterfacePreferences();
  const preferencesPending = useInterfacePreferences().isPending;
  // Shown by default: only a stored `false` removes it, and the card is not loaded before that is known.
  const showEmergencyFund = preferences?.showEmergencyFund ?? true;
  const { period, changePeriod } = useNetWorthPeriod();
  const history = useNetWorthHistory(period);
  const missingValuationsOpen = useMissingValuationsOpen();
  const failure = netWorthErrorKind(netWorth.error, netWorth.isError);

  return (
    <>
      <div className={styles.grid}>
        {netWorth.isPending && netWorth.data === undefined ? (
          <DashboardPageSkeleton period={period} status={t('dashboard.netWorth.loading')} />
        ) : failure !== null || netWorth.data === undefined ? (
          <DashboardState
            kind={failure ?? 'error'}
            onRetry={() => {
              void netWorth.refetch();
              void history.refetch();
            }}
          />
        ) : (
          <>
            <NetWorthCard
              historyDelta={history.data?.delta ?? null}
              historyPending={history.isPending}
              historyFetching={history.isFetching}
              period={period}
              onPeriodChange={changePeriod}
              truncated={history.data?.truncated ?? false}
              historyPoints={history.data?.points ?? null}
              netWorth={netWorth.data}
            />
            <AllocationPanel netWorth={netWorth.data} />
          </>
        )}
        <DashboardMetrics />
        {showEmergencyFund ? (
          <div className={styles.emergencyFund}>
            {preferencesPending ? (
              <EmergencyFundCardSkeleton status={t('goals.emergencyFund.loading')} />
            ) : (
              <Suspense
                fallback={<EmergencyFundCardSkeleton status={t('goals.emergencyFund.loading')} />}
              >
                <EmergencyFundCard />
              </Suspense>
            )}
          </div>
        ) : null}
      </div>

      {missingValuationsOpen && netWorth.data ? (
        <Suspense fallback={null}>
          <MissingValuationsModal
            close={closeMissingValuations}
            contributions={netWorth.data.contributions}
          />
        </Suspense>
      ) : null}

      {apiVersion === undefined ? null : (
        <p className="api-status sr-only" role="status">
          {t('foundation.readyWithVersion', { version: apiVersion })}
        </p>
      )}
    </>
  );
}
