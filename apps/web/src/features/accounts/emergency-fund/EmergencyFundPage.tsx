import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { AccountsTabs } from '@/features/accounts/accounts-tabs/AccountsTabs';
import { EmergencyFundCardSkeleton } from '@/features/goals/emergency-fund/EmergencyFundCardSkeleton';
import { lazyComponent } from '@/lib/lazyComponent';
import styles from './EmergencyFundPage.module.css';

const EmergencyFundCard = lazyComponent(
  () => import('@/features/goals/emergency-fund/EmergencyFundCard'),
  'EmergencyFundCard',
);

/** The same card as the dashboard, shown whatever the dashboard setting says. */
export function EmergencyFundPage() {
  const { t } = useTranslation();

  return (
    <div className={styles.page}>
      <AccountsTabs path="/accounts/emergency-fund" />
      <Suspense fallback={<EmergencyFundCardSkeleton status={t('goals.emergencyFund.loading')} />}>
        <EmergencyFundCard />
      </Suspense>
    </div>
  );
}
