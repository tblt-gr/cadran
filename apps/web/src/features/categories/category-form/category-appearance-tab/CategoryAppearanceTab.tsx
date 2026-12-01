import type { Category } from '@cadran/api-client';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryColorPicker } from '@/features/categories/category-color-picker/CategoryColorPicker';
import { CategoryIconPicker } from '@/features/categories/category-icon-picker/CategoryIconPicker';
import { categoryIcon } from '@/features/categories/category-icons';
import styles from './CategoryAppearanceTab.module.css';

interface CategoryAppearanceTabProps {
  /** Absent when creating: there is nothing inherited to announce yet. */
  category?: Category;
  color: string;
  icon: string;
  iconInvalid: boolean;
  onColorChange: (color: string) => void;
  onIconChange: (icon: string) => void;
}

/** Colour then icon, each followed by the hint of what an unmarked category inherits. */
export function CategoryAppearanceTab({
  category,
  color,
  icon,
  iconInvalid,
  onColorChange,
  onIconChange,
}: CategoryAppearanceTabProps) {
  const { t } = useTranslation();
  const errorId = useId();
  const inheritedIcon = categoryIcon(category?.effectiveIcon);

  return (
    <div className={styles.appearance}>
      <CategoryColorPicker onChange={onColorChange} value={color} />
      {color === '' && category?.color === null && category.effectiveColor ? (
        <p className={styles.hint}>
          {t('categories.tree.inherits', { color: category.effectiveColor })}
        </p>
      ) : null}
      <CategoryIconPicker
        errorId={iconInvalid ? errorId : undefined}
        onChange={onIconChange}
        value={icon}
      />
      {icon === '' && category?.icon === null && inheritedIcon ? (
        <p className={styles.hint}>
          {t('categories.tree.inheritsIcon', {
            icon: t(`categories.identity.icons.${inheritedIcon.key}`),
          })}
        </p>
      ) : null}
      {iconInvalid ? (
        <p className={styles.error} id={errorId} role="alert">
          {t('categories.validation.icon')}
        </p>
      ) : null}
    </div>
  );
}
