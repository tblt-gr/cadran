import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { CategoryMark, hasCategoryMark } from '@/features/categories/category-mark/CategoryMark';
import { buildTree, type TreeNode } from '@/lib/tree/buildTree';
import type { CategoryTreeOption } from './categoryTreeOptions';
import styles from './CategoryTreeSelect.module.css';

const SKELETON_ROWS = 4;
const PATH_SEPARATOR = ' › ';

interface CategoryTreeSelectProps {
  emptyLabel: string;
  /** Reached the selection limit: unchecked rows stay visible but cannot be added. */
  full?: boolean;
  /** Accessible name of the group; the surrounding screen shows its own visible title. */
  legend: string;
  onToggle: (categoryId: string) => void;
  /** `null` while the categories load: the final structure is drawn with blocks for the labels. */
  options: CategoryTreeOption[] | null;
  selected: readonly string[];
}

function bySortOrder(a: CategoryTreeOption, b: CategoryTreeOption): number {
  return a.sortOrder - b.sortOrder || a.label.localeCompare(b.label);
}

/**
 * Several categories picked from the category tree: parents before their children, indented,
 * with the category mark. Each checkbox selects its own category only. A category whose parent
 * is missing from the options is a root (see `buildTree`).
 */
export function CategoryTreeSelect({
  emptyLabel,
  full = false,
  legend,
  onToggle,
  options,
  selected,
}: CategoryTreeSelectProps) {
  if (options === null) {
    return (
      <fieldset className={styles.group}>
        <legend className="sr-only">{legend}</legend>
        <ul className={styles.list}>
          {Array.from({ length: SKELETON_ROWS }, (_, index) => (
            <li key={index}>
              <label className={styles.option}>
                <input disabled type="checkbox" />
                <span aria-hidden="true" className={styles.markSlot}>
                  <span className={`${styles.mark} ${styles.neutral}`} />
                </span>
                <SkeletonBlock className={styles.skeleton} />
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
    );
  }
  if (options.length === 0) {
    return <p>{emptyLabel}</p>;
  }

  const sorted = [...options].sort(bySortOrder);
  const byId = new Map(sorted.map((option) => [option.id, option]));
  /** Ancestry as the accessible name: two "Autre" under different parents stay distinct. */
  function pathOf(option: CategoryTreeOption): string {
    const names = [option.label];
    const seen = new Set([option.id]);
    for (
      let parent = option.parentId === null ? undefined : byId.get(option.parentId);
      parent !== undefined && !seen.has(parent.id);
      parent = parent.parentId === null ? undefined : byId.get(parent.parentId)
    ) {
      seen.add(parent.id);
      names.unshift(parent.label);
    }
    return names.join(PATH_SEPARATOR);
  }

  function renderNodes(nodes: TreeNode<CategoryTreeOption>[]) {
    return nodes.map(({ item, children }) => {
      const checked = selected.includes(item.id);
      return (
        <li key={item.id}>
          <label className={styles.option}>
            <input
              aria-label={pathOf(item)}
              checked={checked}
              disabled={item.disabled || (!checked && full)}
              onChange={() => onToggle(item.id)}
              type="checkbox"
            />
            <span aria-hidden="true" className={styles.markSlot}>
              {hasCategoryMark(item.icon, item.color) ? (
                <CategoryMark color={item.color} icon={item.icon} />
              ) : (
                <span className={`${styles.mark} ${styles.neutral}`} />
              )}
            </span>
            <span className={styles.label}>{item.label}</span>
          </label>
          {children.length > 0 ? (
            <ul className={`${styles.list} ${styles.children}`}>{renderNodes(children)}</ul>
          ) : null}
        </li>
      );
    });
  }

  return (
    <fieldset className={styles.group}>
      <legend className="sr-only">{legend}</legend>
      <ul className={styles.list}>{renderNodes(buildTree(sorted))}</ul>
    </fieldset>
  );
}
