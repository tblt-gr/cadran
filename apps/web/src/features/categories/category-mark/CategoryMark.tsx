import { ColorDot } from '@/components/ui/color-dot/ColorDot';
import { canonicalCategoryColor } from '@/features/categories/category-color';
import { categoryIcon } from '@/features/categories/category-icons';
import styles from './CategoryMark.module.css';

interface CategoryMarkProps {
  color: string | null | undefined;
  icon: string | null | undefined;
  /** The category name, announced and shown as a tooltip when the mark is not decorative. */
  label?: string;
  /** The name is written right beside the mark: hide it from assistive technology. */
  decorative?: boolean;
}

/** Whether a category has anything to draw: a known icon or a canonical colour. */
export function hasCategoryMark(
  icon: string | null | undefined,
  color: string | null | undefined,
): boolean {
  return Boolean(categoryIcon(icon) || canonicalCategoryColor(color));
}

/**
 * The mark of a category without its name: the traced icon stroked in the category colour, or a
 * dot when there is no icon. Neither of the two draws nothing at all.
 */
export function CategoryMark({ color, decorative = true, icon, label }: CategoryMarkProps) {
  if (!hasCategoryMark(icon, color)) return null;
  const artwork = categoryIcon(icon);
  const mark = canonicalCategoryColor(color);

  return (
    <span
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : label}
      className={styles.glyph}
      data-color={mark ?? undefined}
      data-icon={artwork?.key ?? 'none'}
      role={decorative ? undefined : 'img'}
      title={decorative ? undefined : label}
    >
      {artwork ? (
        <svg aria-hidden="true" className={styles.art} focusable="false" viewBox="0 0 24 24">
          <path d={artwork.path} stroke={mark ?? undefined} />
        </svg>
      ) : (
        <ColorDot color={mark} />
      )}
    </span>
  );
}
