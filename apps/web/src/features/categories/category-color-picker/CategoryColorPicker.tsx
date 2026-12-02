import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { canonicalCategoryColor } from '@/features/categories/category-color';
import styles from './CategoryColorPicker.module.css';

/** What the selector shows while the category has no colour of its own. */
const NEUTRAL_START = '#808080';

interface CategoryColorPickerProps {
  /** Set once a submit was refused: the id of the message that explains why. */
  errorId?: string;
  onChange: (value: string) => void;
  value: string;
}

/**
 * "No colour" is a native radio and the colour two native inputs, so the keyboard needs no handler.
 * `value` is what was typed: it may be incomplete until the form refuses it.
 */
export function CategoryColorPicker({ errorId, onChange, value }: CategoryColorPickerProps) {
  const { t } = useTranslation();
  const id = useId();
  const color = canonicalCategoryColor(value);

  return (
    <fieldset className={styles.picker}>
      <legend>{t('categories.fields.color')}</legend>

      <div className={styles.row}>
        <label className={styles.cell}>
          <input
            checked={value === ''}
            className="sr-only"
            name={id}
            onChange={() => onChange('')}
            type="radio"
          />
          <span className={styles.box}>
            <span className={styles.mark} data-selected-mark>
              <Icon name="check-circle" size={12} />
            </span>
            {t('categories.identity.noColor')}
          </span>
        </label>

        <label className={styles.cell} data-selected={color ? '' : undefined}>
          <input
            aria-label={t('categories.identity.nativeColor')}
            className={styles.native}
            onChange={(event) => onChange(event.target.value.toUpperCase())}
            type="color"
            value={color ?? NEUTRAL_START}
          />
          <span className={styles.mark} data-selected-mark>
            <Icon name="check-circle" size={12} />
          </span>
        </label>

        <label className={styles.hex}>
          <span>{t('categories.identity.hexColor')}</span>
          <input
            aria-describedby={errorId}
            aria-invalid={errorId ? true : undefined}
            autoComplete="off"
            data-field="color"
            onChange={(event) => onChange(event.target.value.trim())}
            placeholder="#RRGGBB"
            spellCheck={false}
            value={value}
          />
        </label>
      </div>
    </fieldset>
  );
}
