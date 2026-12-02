import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { canonicalCategoryColor } from '@/features/categories/category-color';
import styles from './CategoryColorPicker.module.css';

/** What the selector shows while the category has no colour of its own. */
const NEUTRAL_START = '#808080';

interface CategoryColorPickerProps {
  onChange: (value: string) => void;
  value: string;
}

/** "No colour" is a native radio and the colour a native input, so the keyboard needs no handler. */
export function CategoryColorPicker({ onChange, value }: CategoryColorPickerProps) {
  const { t } = useTranslation();
  const id = useId();
  const hasColor = value !== '';

  return (
    <fieldset className={styles.picker}>
      <legend>{t('categories.fields.color')}</legend>

      <div className={styles.row}>
        <label className={styles.cell}>
          <input
            checked={!hasColor}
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

        <label className={styles.cell} data-selected={hasColor ? '' : undefined}>
          <input
            aria-label={t('categories.identity.nativeColor')}
            className={styles.native}
            onChange={(event) => onChange(event.target.value.toUpperCase())}
            type="color"
            value={canonicalCategoryColor(value) ?? NEUTRAL_START}
          />
          <span className={styles.mark} data-selected-mark>
            <Icon name="check-circle" size={12} />
          </span>
        </label>
      </div>
    </fieldset>
  );
}
