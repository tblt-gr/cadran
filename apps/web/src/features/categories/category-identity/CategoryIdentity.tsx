import type { ReactNode } from 'react';
import { CategoryMark } from '@/features/categories/category-mark/CategoryMark';
import styles from './CategoryIdentity.module.css';

interface CategoryIdentityProps {
  color?: string | null;
  icon?: string | null;
  /** Also accepts the combobox input, keeping editable text immediately beside the glyph. */
  label: ReactNode;
}

/**
 * One tag per category on a neutral surface. The stored colour marks the tag, never fills it: it
 * strokes the glyph, or draws a dot when there is no glyph, so the label keeps the interface's
 * own ink whatever hex the owner chose. Both pieces of metadata are optional and their absence
 * removes pixels: no placeholder glyph and no reserved gap.
 */
export function CategoryIdentity({ color, icon, label }: CategoryIdentityProps) {
  return (
    <span className={styles.identity}>
      <CategoryMark color={color} icon={icon} />
      <span className={styles.label}>{label}</span>
    </span>
  );
}
