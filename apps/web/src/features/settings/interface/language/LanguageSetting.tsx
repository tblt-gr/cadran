import type { InterfacePreferences } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { isLanguage, LANGUAGES } from '@/i18n';
import styles from '@/features/settings/interface/InterfaceSettingsPage.module.css';

interface LanguageSettingProps {
  /** `null` while the preference loads: the static text and the control stay real, disabled. */
  preferences: InterfacePreferences | null;
  onChange: (patch: Pick<InterfacePreferences, 'language'>) => void;
}

/** Interface language of the workspace. Never disabled while saving: the select keeps its focus. */
export function LanguageSetting({ preferences, onChange }: LanguageSettingProps) {
  const { t, i18n } = useTranslation();

  return (
    <label className={styles.fieldLabel}>
      <span>{t('settings.language.label')}</span>
      <select
        disabled={preferences === null}
        onChange={(event) => {
          if (isLanguage(event.target.value)) onChange({ language: event.target.value });
        }}
        value={preferences?.language ?? i18n.language}
      >
        {LANGUAGES.map((language) => (
          <option key={language} lang={language} value={language}>
            {t(`settings.language.names.${language}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
