import type { MonthlyRecapPreferences } from '@cadran/api-client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InlineError } from '@/components/ui/inline-error/InlineError';
import { SettingSummary } from '@/components/ui/setting-summary/SettingSummary';
import { useSession } from '@/features/auth/useSession';
import { RecapPreferencesModal } from '@/features/budget/monthly-budget/monthly-recap/recap-preferences/RecapPreferencesModal';
import { useRecapPreferences } from '@/features/budget/monthly-budget/monthly-recap/useMonthlyRecap';

/** The axes and categories detailed in the monthly flows summary, shared with its settings button. */
export function RecapDisplaySettings() {
  const { t } = useTranslation();
  const preferences = useRecapPreferences();
  const session = useSession();
  // The draft of the modal keeps the version it was opened on, so a change made meanwhile is refused.
  const [editing, setEditing] = useState<MonthlyRecapPreferences | null>(null);
  const data = preferences.data ?? null;
  const readOnly = session.data !== undefined && session.data.workspace?.role !== 'OWNER';

  if (data === null && preferences.isError) {
    return (
      <InlineError
        message={t('budget.monthly.recap.preferences.error')}
        onRetry={() => void preferences.refetch()}
      />
    );
  }

  const summary = data
    ? t('settings.interface.monthly.summary', {
        axes: t('settings.interface.monthly.axes', { count: data.visibleAxes.length }),
        categories: t('settings.interface.monthly.categories', {
          count: data.visibleCategoryIds.length,
        }),
      })
    : null;

  async function reload() {
    const { data: current } = await preferences.refetch();
    // A modal closed while reading stays closed.
    setEditing((opened) => (opened && current ? current : opened));
  }

  return (
    <>
      <SettingSummary
        actionLabel={t('settings.interface.monthly.edit')}
        disabled={data === null || preferences.isFetching}
        onEdit={readOnly ? undefined : () => setEditing(data)}
        summary={summary}
      />
      {editing ? (
        <RecapPreferencesModal
          close={() => setEditing(null)}
          key={editing.version}
          onReload={() => void reload()}
          preferences={editing}
          representedCategoryIds={null}
        />
      ) : null}
    </>
  );
}
