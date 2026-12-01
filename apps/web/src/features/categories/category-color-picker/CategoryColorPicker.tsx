import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorDot } from '@/components/ui/color-dot/ColorDot';
import { Icon } from '@/components/ui/icon/Icon';
import { canonicalCategoryColor } from '@/features/categories/category-color';
import { CATEGORY_COLOR_SWATCHES } from './categoryColorSwatches';
import styles from './CategoryColorPicker.module.css';

/** Where a custom colour starts when the category had none: a plain neutral grey. */
const NEUTRAL_START = '#808080';

interface CategoryColorPickerProps {
  onChange: (value: string) => void;
  value: string;
}

function isSwatch(color: string | null) {
  return CATEGORY_COLOR_SWATCHES.some((swatch) => swatch.value === color);
}

/** Native radios, so the choice is keyboard-operable and announced without custom key handlers. */
export function CategoryColorPicker({ onChange, value }: CategoryColorPickerProps) {
  const { t } = useTranslation();
  const id = useId();
  const canonical = canonicalCategoryColor(value);
  const invalid = value !== '' && canonical === null;
  // Held apart from the value: a custom colour being typed may pass through a swatch.
  const [custom, setCustom] = useState(() => value !== '' && !isSwatch(canonical));

  function choose(next: string) {
    setCustom(false);
    onChange(next);
  }

  return (
    <fieldset className={styles.picker}>
      <legend>{t('categories.fields.color')}</legend>

      <div className={styles.swatches}>
        <label className={`${styles.cell} ${styles.text}`}>
          <input
            checked={!custom && value === ''}
            className="sr-only"
            name={id}
            onChange={() => choose('')}
            type="radio"
          />
          <span className={styles.box}>
            <span className={styles.mark} data-selected-mark>
              <Icon name="check-circle" size={14} />
            </span>
            {t('categories.identity.noColor')}
          </span>
        </label>

        {CATEGORY_COLOR_SWATCHES.map((swatch) => (
          <label className={styles.cell} key={swatch.key}>
            <input
              checked={!custom && canonical === swatch.value}
              className="sr-only"
              name={id}
              onChange={() => choose(swatch.value)}
              type="radio"
            />
            <span className={styles.box}>
              <ColorDot color={swatch.value} />
              <span className={styles.mark} data-selected-mark>
                <Icon name="check-circle" size={14} />
              </span>
            </span>
            <span className="sr-only">{t(`categories.identity.swatches.${swatch.key}`)}</span>
          </label>
        ))}

        <label className={`${styles.cell} ${styles.text}`}>
          <input
            checked={custom}
            className="sr-only"
            name={id}
            onChange={() => {
              setCustom(true);
              if (value === '') onChange(NEUTRAL_START);
            }}
            type="radio"
          />
          <span className={styles.box}>
            <span className={styles.mark} data-selected-mark>
              <Icon name="check-circle" size={14} />
            </span>
            {t('categories.identity.customColor')}
          </span>
        </label>
      </div>

      {custom ? (
        <>
          <div className={styles.custom}>
            <label>
              <span>{t('categories.identity.nativeColor')}</span>
              <input
                onChange={(event) => onChange(event.target.value.toUpperCase())}
                type="color"
                // A half-typed hex keeps the control on the last usable colour
                // instead of snapping to black while the owner is still typing.
                value={canonical ?? NEUTRAL_START}
              />
            </label>
            <label>
              <span>{t('categories.identity.hex')}</span>
              <input
                aria-describedby={`${id}-help`}
                aria-invalid={invalid ? true : undefined}
                autoComplete="off"
                data-field="color"
                maxLength={7}
                onChange={(event) => onChange(event.target.value.toUpperCase())}
                placeholder="#RRGGBB"
                spellCheck={false}
                value={value}
              />
            </label>
          </div>
          <p className={invalid ? styles.error : styles.hint} id={`${id}-help`}>
            {t(invalid ? 'categories.validation.color' : 'categories.identity.colorHelp')}
          </p>
        </>
      ) : null}
    </fieldset>
  );
}
