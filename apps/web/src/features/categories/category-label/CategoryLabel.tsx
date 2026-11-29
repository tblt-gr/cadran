import type { ReactNode } from 'react';
import { CategoryMark } from '@/features/categories/category-mark/CategoryMark';
import styles from './CategoryLabel.module.css';

/**
 * A category name preceded by its mark, without the tag surface of CategoryIdentity: for legends
 * and lists where the row already is the surface. No icon nor colour draws no mark.
 */
export function CategoryLabel({
  color,
  icon,
  children,
}: {
  color?: string | null;
  icon?: string | null;
  children: ReactNode;
}) {
  return (
    <span className={styles.label}>
      <CategoryMark color={color} icon={icon} />
      <span className={styles.text}>{children}</span>
    </span>
  );
}
