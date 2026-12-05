import type { DashboardPins } from '@cadran/api-client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsTabs } from '@/components/layout/settings-tabs/SettingsTabs';
import { InlineError } from '@/components/ui/inline-error/InlineError';
import { SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { Toast } from '@/components/ui/toast/Toast';
import { DashboardPinsCard } from '@/features/dashboard-pins-settings/DashboardPinsCard';
import { useDashboardPinsHelp } from '@/features/dashboard-pins-settings/useDashboardPinsHelp';
import { RecapDisplaySettings } from '@/features/recap-display-settings/RecapDisplaySettings';
import { ReportDisplaySettings } from '@/features/report-display-settings/ReportDisplaySettings';
import { AboutCard } from './AboutCard';
import { InterfaceSection } from './interface-section/InterfaceSection';
import { InterfacePreferencesError } from './interfacePreferencesError';
import { LanguageCard } from './LanguageCard';
import { UpcomingSetting } from './UpcomingSetting';
import { useInterfacePreferences, useSaveInterfacePreferences } from './useInterfacePreferences';
import styles from './InterfaceSettingsPage.module.css';

/**
 * Workspace display preferences, saved on the server so every device shows the same figures. Each
 * section loads and fails on its own, so one unreadable resource never hides the others.
 */
export function InterfaceSettingsPage() {
  const { t } = useTranslation();
  const preferences = useInterfacePreferences();
  const save = useSaveInterfacePreferences();
  const pinsHelp = useDashboardPinsHelp();
  const [saved, setSaved] = useState(false);
  const data = preferences.data ?? null;
  const loading = data === null && !preferences.isError;

  const change = (patch: { includeUpcoming?: boolean; dashboardPins?: DashboardPins }) => {
    if (!data) return;
    setSaved(false);
    save.mutate(
      {
        includeUpcoming: patch.includeUpcoming ?? data.includeUpcoming,
        dashboardPins: patch.dashboardPins ?? data.dashboardPins,
        version: data.version,
      },
      { onSuccess: () => setSaved(true) },
    );
  };
  const failure =
    save.error instanceof InterfacePreferencesError &&
    (save.error.kind === 'stale' || save.error.kind === 'conflict')
      ? 'settings.interface.stale'
      : 'settings.interface.saveError';
  const unreadable =
    data === null && preferences.isError ? (
      <InlineError
        message={t('settings.interface.error.description')}
        onRetry={() => void preferences.refetch()}
      />
    ) : null;

  return (
    <div aria-busy={loading || undefined} className={styles.page}>
      {loading ? <SkeletonStatus>{t('settings.interface.loading')}</SkeletonStatus> : null}
      <SettingsTabs path="/parameters/interface" />
      {saved ? (
        <Toast onDismiss={() => setSaved(false)}>{t('settings.interface.saved')}</Toast>
      ) : null}
      {save.isError ? (
        <p className={styles.help} role="alert">
          {t(failure)}
        </p>
      ) : null}
      <InterfaceSection
        description={t('settings.interface.sections.general.description')}
        id="settings-general"
        title={t('settings.interface.sections.general.title')}
      >
        {unreadable ?? (
          <UpcomingSetting
            onChange={(includeUpcoming) => change({ includeUpcoming })}
            pending={save.isPending}
            preferences={data}
          />
        )}
      </InterfaceSection>
      <InterfaceSection
        description={pinsHelp}
        id="settings-summary"
        title={t('settings.interface.sections.summary.title')}
      >
        {unreadable ?? (
          <DashboardPinsCard
            onChange={(dashboardPins) => change({ dashboardPins })}
            pending={save.isPending}
            preferences={data}
          />
        )}
      </InterfaceSection>
      <InterfaceSection
        description={t('settings.interface.sections.reports.description')}
        id="settings-reports"
        title={t('settings.interface.sections.reports.title')}
      >
        <ReportDisplaySettings />
      </InterfaceSection>
      <InterfaceSection
        description={t('settings.interface.sections.monthly.description')}
        id="settings-monthly"
        title={t('settings.interface.sections.monthly.title')}
      >
        <RecapDisplaySettings />
      </InterfaceSection>
      <LanguageCard />
      <AboutCard />
    </div>
  );
}
