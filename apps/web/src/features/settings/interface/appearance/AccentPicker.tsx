import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { ACCENTS, type Accent } from '@/lib/appearance';
import styles from './AccentPicker.module.css';

interface AccentPickerProps {
  /** `null` while the preference loads. */
  value: Accent | null;
  onChange: (accent: Accent) => void;
}

/** One of the six proposed colours, each named: the choice never rests on the colour alone. */
export function AccentPicker({ value, onChange }: AccentPickerProps) {
  const { t } = useTranslation();
  const name = useId();

  return (
    <fieldset className={styles.picker} disabled={value === null}>
      <legend>{t('settings.interface.appearance.accent')}</legend>
      <div className={styles.swatches}>
        {ACCENTS.map((accent) => (
          <label className={styles.option} key={accent}>
            <input
              checked={value === accent}
              className="sr-only"
              name={name}
              onChange={() => onChange(accent)}
              type="radio"
              value={accent}
            />
            <span aria-hidden="true" className={styles.swatch} data-swatch={accent} />
            <span>{t(`settings.interface.appearance.accents.${accent}`)}</span>
            <span aria-hidden="true" className={styles.check}>
              ✓
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
