import { ColorDot } from '@/components/ui/color-dot/ColorDot';
import { canonicalCategoryColor } from '@/features/categories/category-color';
import { ACCENT_COLOUR } from '@/lib/default-colours';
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

/**
 * The mark of a category without its name: the traced icon stroked in the category colour, or a
 * dot when there is no icon. A category without a colour of its own takes the accent of the
 * interface, so the mark follows the chosen theme.
 */
export function CategoryMark({ color, decorative = true, icon, label }: CategoryMarkProps) {
  const artwork = categoryIcon(icon);
  const mark = canonicalCategoryColor(color) ?? ACCENT_COLOUR;

  return (
    <span
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : label}
      className={styles.glyph}
      data-color={mark}
      data-icon={artwork?.key ?? 'none'}
      role={decorative ? undefined : 'img'}
      title={decorative ? undefined : label}
    >
      {artwork ? (
        <svg aria-hidden="true" className={styles.art} focusable="false" viewBox="0 0 24 24">
          <path d={artwork.path} stroke={mark} />
        </svg>
      ) : (
        <ColorDot color={mark} />
      )}
    </span>
  );
}
