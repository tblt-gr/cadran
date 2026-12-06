import type { InterfacePreferences } from '@cadran/api-client';
import { AccentPicker } from './AccentPicker';
import { ThemePicker } from './ThemePicker';
import styles from './AppearanceSetting.module.css';

interface AppearanceSettingProps {
  /** `null` while the preference loads: the static text and the controls stay real, disabled. */
  preferences: InterfacePreferences | null;
  onChange: (patch: Partial<Pick<InterfacePreferences, 'theme' | 'accent'>>) => void;
}

/** Theme and main colour. Never disabled while saving: arrow keys must keep their focus. */
export function AppearanceSetting({ preferences, onChange }: AppearanceSettingProps) {
  return (
    <div className={styles.appearance}>
      <ThemePicker
        accent={preferences?.accent ?? 'platine'}
        onChange={(theme) => onChange({ theme })}
        value={preferences?.theme ?? null}
      />
      <AccentPicker
        onChange={(accent) => onChange({ accent })}
        value={preferences?.accent ?? null}
      />
    </div>
  );
}
