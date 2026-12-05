import type { Category } from '@cadran/api-client';

export interface CategoryTreeOption {
  id: string;
  parentId: string | null;
  label: string;
  sortOrder: number;
  icon: string | null;
  color: string | null;
  /** Shown only to keep the hierarchy readable: it cannot be picked here. */
  disabled?: boolean;
}

/**
 * The eligible categories, plus their ineligible ancestors as disabled rows so that no child is
 * shown without its parents.
 */
export function categoryTreeOptions(
  categories: ReadonlyMap<string, Category>,
  eligible: (category: Category) => boolean,
): CategoryTreeOption[] {
  const options = new Map<string, CategoryTreeOption>();
  const add = (category: Category, disabled: boolean) =>
    options.set(category.id, {
      id: category.id,
      parentId: category.parentId,
      label: category.label,
      sortOrder: category.sortOrder,
      icon: category.effectiveIcon,
      color: category.effectiveColor,
      disabled,
    });

  for (const category of categories.values()) {
    if (!eligible(category)) continue;
    add(category, false);
    for (
      let parent = category.parentId === null ? undefined : categories.get(category.parentId);
      parent !== undefined && !options.has(parent.id);
      parent = parent.parentId === null ? undefined : categories.get(parent.parentId)
    ) {
      // An eligible ancestor met later in the loop overwrites this row as enabled.
      add(parent, true);
    }
  }

  return [...options.values()];
}
