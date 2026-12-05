import type { InterfacePreferences } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import styles from './InterfaceSettingsPage.module.css';

interface EmergencyFundSettingProps {
  /** `null` while the preference loads: the static text and the control stay real, disabled. */
  preferences: InterfacePreferences | null;
  pending: boolean;
  onChange: (showEmergencyFund: boolean) => void;
}

/** Whether the dashboard carries the emergency fund card; the Accounts tab always does. */
export function EmergencyFundSetting({
  preferences,
  pending,
  onChange,
}: EmergencyFundSettingProps) {
  const { t } = useTranslation();

  return (
    <>
      <label className={styles.checkboxLabel}>
        <input
          aria-describedby="settings-interface-emergency-fund-help"
          checked={preferences?.showEmergencyFund ?? true}
          disabled={preferences === null || pending}
          onChange={(event) => onChange(event.target.checked)}
          type="checkbox"
        />
        <span>{t('settings.interface.emergencyFund.label')}</span>
      </label>
      <p className={styles.help} id="settings-interface-emergency-fund-help">
        {t('settings.interface.emergencyFund.help')}
      </p>
    </>
  );
}
