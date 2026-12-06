import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { THEMES, type Accent } from '@/lib/appearance';
import type { Theme } from '@/lib/appearance';
import { ThemeMockup } from './ThemeMockup';
import styles from './ThemePicker.module.css';

interface ThemePickerProps {
  /** `null` while the preference loads. */
  value: Theme | null;
  /** The chosen colour, which every mock-up wears; platinum while it loads. */
  accent: Accent;
  onChange: (theme: Theme) => void;
}

/** Three tiles, each a mock-up of its theme: the choice never rests on the picture or colour alone. */
export function ThemePicker({ value, accent, onChange }: ThemePickerProps) {
  const { t } = useTranslation();
  const name = useId();

  return (
    <fieldset className={styles.picker} disabled={value === null}>
      <legend>{t('settings.interface.appearance.theme')}</legend>
      <div className={styles.tiles}>
        {THEMES.map((theme) => (
          <label className={styles.tile} key={theme}>
            <input
              checked={value === theme}
              className="sr-only"
              name={name}
              onChange={() => onChange(theme)}
              type="radio"
              value={theme}
            />
            <span className={styles.frame}>
              {theme === 'system' ? (
                <>
                  <ThemeMockup accent={accent} className={styles.darkHalf} theme="dark" />
                  <ThemeMockup accent={accent} className={styles.lightHalf} theme="light" />
                </>
              ) : (
                <ThemeMockup accent={accent} theme={theme} />
              )}
            </span>
            <span className={styles.caption}>
              <span>{t(`settings.interface.appearance.themes.${theme}`)}</span>
              <span aria-hidden="true" className={styles.check}>
                ✓
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
