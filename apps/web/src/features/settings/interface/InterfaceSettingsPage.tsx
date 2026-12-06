import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingsTabs } from '@/components/layout/settings-tabs/SettingsTabs';
import { InlineError } from '@/components/ui/inline-error/InlineError';
import { SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { Toast } from '@/components/ui/toast/Toast';
import { DashboardPinsCard } from '@/features/dashboard-pins-settings/DashboardPinsCard';
import { useDashboardPinsHelp } from '@/features/dashboard-pins-settings/useDashboardPinsHelp';
import { PortfolioDisplaySettings } from '@/features/portfolio-display-settings/PortfolioDisplaySettings';
import { RecapDisplaySettings } from '@/features/recap-display-settings/RecapDisplaySettings';
import { ReportDisplaySettings } from '@/features/report-display-settings/ReportDisplaySettings';
import { useAmountPrivacy } from '@/hooks/use-amount-privacy';
import { AboutCard } from './AboutCard';
import { AppearanceSetting } from './appearance/AppearanceSetting';
import { useChangeAmountsHidden } from './amount-privacy/useAmountsHidden';
import { CheckboxSetting } from './CheckboxSetting';
import { EmergencyFundSetting } from './EmergencyFundSetting';
import { InterfaceSection } from './interface-section/InterfaceSection';
import { interfaceSaveFailureKey } from './interfacePreferencesError';
import { LanguageSetting } from './language/LanguageSetting';
import { UpcomingSetting } from './UpcomingSetting';
import {
  useInterfacePreferences,
  useShownInterfacePreferences,
  useUpdateInterfacePreferences,
  type InterfacePreferencesPatch,
} from './useInterfacePreferences';
import styles from './InterfaceSettingsPage.module.css';

/**
 * Workspace display preferences, saved on the server so every device shows the same figures. Each
 * section loads and fails on its own, so one unreadable resource never hides the others.
 */
export function InterfaceSettingsPage() {
  const { t } = useTranslation();
  const preferences = useInterfacePreferences();
  const save = useUpdateInterfacePreferences();
  const shown = useShownInterfacePreferences();
  const amountsHidden = useAmountPrivacy();
  const changeAmountsHidden = useChangeAmountsHidden();
  const pinsHelp = useDashboardPinsHelp();
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<ReturnType<typeof interfaceSaveFailureKey> | null>(null);
  const data = preferences.data ?? null;
  const loading = data === null && !preferences.isError;

  const confirm = async (write: Promise<unknown>) => {
    setSaved(false);
    setFailure(null);
    await write;
    setSaved(true);
  };
  const track = (write: Promise<unknown>) => {
    confirm(write).catch((error: unknown) => setFailure(interfaceSaveFailureKey(error)));
  };
  const change = (patch: InterfacePreferencesPatch) => track(save.mutateAsync(patch));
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
      {failure ? (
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
          <>
            <UpcomingSetting
              onChange={(includeUpcoming) => change({ includeUpcoming })}
              pending={save.isPending}
              preferences={data}
            />
            <CheckboxSetting
              checked={data !== null && amountsHidden}
              disabled={data === null}
              label={t('privacy.hide')}
              onChange={(next) => track(changeAmountsHidden(next))}
            />
            <AppearanceSetting onChange={change} preferences={shown ?? null} />
            <LanguageSetting onChange={change} preferences={shown ?? null} />
          </>
        )}
      </InterfaceSection>
      <InterfaceSection
        description={pinsHelp}
        id="settings-summary"
        title={t('settings.interface.sections.summary.title')}
      >
        {unreadable ?? (
          <>
            <DashboardPinsCard
              onChange={(dashboardPins) => change({ dashboardPins })}
              pending={save.isPending}
              preferences={shown ?? data}
            />
            <EmergencyFundSetting
              onChange={(showEmergencyFund) => change({ showEmergencyFund })}
              pending={save.isPending}
              preferences={data}
            />
          </>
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
        {unreadable ?? (
          <CheckboxSetting
            checked={data?.showEmptyTransferAccounts ?? false}
            disabled={data === null || save.isPending}
            label={t('settings.interface.emptyTransferAccounts')}
            onChange={(showEmptyTransferAccounts) => change({ showEmptyTransferAccounts })}
          />
        )}
      </InterfaceSection>
      <InterfaceSection
        description={t('settings.interface.sections.portfolio.description')}
        id="settings-portfolio"
        title={t('settings.interface.sections.portfolio.title')}
      >
        {unreadable ?? (
          <PortfolioDisplaySettings
            onChange={(patch) => confirm(save.mutateAsync(patch))}
            preferences={data}
          />
        )}
      </InterfaceSection>
      <AboutCard />
    </div>
  );
}
