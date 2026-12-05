import type { MonthlyRecapPreferences } from '@cadran/api-client';
import { formatCalendarMonth } from '@/lib/decimal';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { useSession } from '@/features/auth/useSession';
import { AccountRecap } from './account-recap/AccountRecap';
import { PendingMark } from './pending-mark/PendingMark';
import { RecapPreferencesModal } from './recap-preferences/RecapPreferencesModal';
import { TotalsCard } from './totals-card/TotalsCard';
import { useMonthlyRecap, useRecapPreferences } from './useMonthlyRecap';
import { WealthCard } from './wealth-card/WealthCard';
import { TotalsCardPlaceholder } from './totals-card/TotalsCardPlaceholder';
import styles from './MonthlyRecap.module.css';

export function MonthlyRecap({
  month,
  leading,
  announce = true,
  enabled = true,
}: {
  month: string;
  leading?: ReactNode;
  announce?: boolean;
  enabled?: boolean;
}) {
  const { i18n, t } = useTranslation();
  const recap = useMonthlyRecap(month, undefined, enabled);
  const preferences = useRecapPreferences();
  const session = useSession();
  // The draft of the modal keeps the version it was opened on: only its reload button replaces it.
  const [editing, setEditing] = useState<MonthlyRecapPreferences | null>(null);
  const owner = session.data?.workspace?.role === 'OWNER';
  if (recap.isPending && recap.data === undefined)
    return (
      // Keyed apart from the loaded aside: the account table sets its folding when it mounts.
      <aside
        aria-busy="true"
        aria-label={t('budget.monthly.recap.label')}
        className={styles.recap}
        data-testid="monthly-recap-skeleton"
        key="pending"
      >
        {announce ? <SkeletonStatus>{t('budget.monthly.recap.loading')}</SkeletonStatus> : null}
        <div className={styles.column}>
          <div className={styles.wealth}>
            <WealthCard netWorth={null} provisional={false} />
          </div>
          <div className={styles.totals}>
            <TotalsCardPlaceholder />
          </div>
        </div>
        <div className={styles.column}>
          <div className={styles.accounts}>
            <AccountRecap accounts={null} currentAsOf={null} groups={null} previousAsOf={null} />
          </div>
          {leading ? <div className={styles.leading}>{leading}</div> : null}
        </div>
      </aside>
    );
  if (recap.isError || !recap.data)
    return (
      <div className={styles.recap}>
        {leading ? <div className={styles.leading}>{leading}</div> : null}
        <aside className={`card ${styles.state}`} role="alert">
          <h3>{t('budget.monthly.recap.error.title')}</h3>
          <p>{formatCalendarMonth(month, i18n.language)}</p>
          <p>{t('budget.monthly.recap.error.description')}</p>
          <button className="secondary-action" onClick={() => void recap.refetch()} type="button">
            {t('foundation.retry')}
          </button>
        </aside>
      </div>
    );
  const data = recap.data;
  async function reloadPreferences() {
    const { data: current } = await preferences.refetch();
    // A modal closed while reading stays closed.
    setEditing((opened) => (opened && current ? current : opened));
  }
  return (
    <aside aria-label={t('budget.monthly.recap.label')} className={styles.recap}>
      {data.state === 'EMPTY' ? (
        <p className={styles.pending}>{t('budget.monthly.recap.empty')}</p>
      ) : null}
      <div className={styles.column}>
        <div className={styles.wealth}>
          <WealthCard
            currentAsOf={data.currentAsOf}
            previousAsOf={data.previousAsOf}
            netWorth={data.netWorth}
            provisional={data.provisional}
          />
        </div>
        <div className={styles.totals}>
          {preferences.isPending ? (
            <div aria-busy="true">
              <SkeletonStatus>{t('budget.monthly.recap.preferences.loading')}</SkeletonStatus>
              <TotalsCardPlaceholder />
            </div>
          ) : preferences.isError || !preferences.data ? (
            <section className={`card ${styles.preferenceState}`} role="alert">
              <h3>{t('budget.monthly.recap.totals.title')}</h3>
              <p>{formatCalendarMonth(month, i18n.language)}</p>
              <p>{t('budget.monthly.recap.preferences.error')}</p>
              <button
                className="secondary-action"
                onClick={() => void preferences.refetch()}
                type="button"
              >
                {t('foundation.retry')}
              </button>
            </section>
          ) : (
            <TotalsCard
              info={<PendingMark pending={data.state === 'PENDING'} />}
              month={month}
              onConfigure={() => setEditing(preferences.data)}
              owner={owner}
              totals={data.totals}
              visibleAxes={preferences.data.visibleAxes}
              visibleCategoryIds={preferences.data.visibleCategoryIds}
            />
          )}
        </div>
      </div>
      <div className={styles.column}>
        <div className={styles.accounts}>
          <AccountRecap
            accounts={data.accounts}
            currentAsOf={data.currentAsOf}
            groups={data.groups}
            previousAsOf={data.previousAsOf}
          />
        </div>
        {leading ? <div className={styles.leading}>{leading}</div> : null}
      </div>
      {editing ? (
        <RecapPreferencesModal
          close={() => setEditing(null)}
          key={editing.version}
          onReload={() => void reloadPreferences()}
          preferences={editing}
          representedCategoryIds={data.totals.categories.map((category) => category.id)}
        />
      ) : null}
    </aside>
  );
}
