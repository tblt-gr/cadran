import type { InterfacePreferences } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@/components/ui/segmented-control/SegmentedControl';
import { THEMES, type Theme } from '@/lib/appearance';
import { AccentPicker } from './AccentPicker';
import { AppearancePreview } from './AppearancePreview';
import styles from './AppearanceSetting.module.css';

interface AppearanceSettingProps {
  /** `null` while the preference loads: the static text and the controls stay real, disabled. */
  preferences: InterfacePreferences | null;
  onChange: (patch: Partial<Pick<InterfacePreferences, 'theme' | 'accent'>>) => void;
}

/** Theme and main colour. Never disabled while saving: arrow keys must keep their focus. */
export function AppearanceSetting({ preferences, onChange }: AppearanceSettingProps) {
  const { t } = useTranslation();

  return (
    <div className={styles.appearance}>
      <div className={styles.theme}>
        <span>{t('settings.interface.appearance.theme')}</span>
        <SegmentedControl<Theme | ''>
          disabled={preferences === null}
          label={t('settings.interface.appearance.theme')}
          onChange={(theme) => {
            if (theme !== '') onChange({ theme });
          }}
          options={THEMES.map((theme) => ({
            value: theme,
            label: t(`settings.interface.appearance.themes.${theme}`),
          }))}
          value={preferences?.theme ?? ''}
        />
      </div>
      <AccentPicker
        onChange={(accent) => onChange({ accent })}
        value={preferences?.accent ?? null}
      />
      <AppearancePreview />
    </div>
  );
}
