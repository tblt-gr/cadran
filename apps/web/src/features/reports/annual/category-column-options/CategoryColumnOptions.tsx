import { useTranslation } from 'react-i18next';
import { CategoryTreeSelect } from '@/features/categories/category-tree-select/CategoryTreeSelect';
import type { CatalogueEntry } from '@/features/reports/annual/useColumnCatalogue';

const COLUMN_PREFIX = 'category:';

interface CategoryColumnOptionsProps {
  /** `null` while the catalogue loads. */
  entries: CatalogueEntry[] | null;
  /** Reached the column limit: unchecked options stay visible but cannot be added. */
  full: boolean;
  onToggle: (columnId: string) => void;
  selected: readonly string[];
}

/**
 * Category columns picked from the category tree. Tree order applies to these choices only,
 * never to the order of the selected columns.
 */
export function CategoryColumnOptions({
  entries,
  full,
  onToggle,
  selected,
}: CategoryColumnOptionsProps) {
  const { t } = useTranslation();

  return (
    <CategoryTreeSelect
      emptyLabel={t('reports.annual.picker.none')}
      full={full}
      legend={t('reports.annual.picker.categories')}
      onToggle={(id) => onToggle(`${COLUMN_PREFIX}${id}`)}
      options={
        entries?.map((entry) => ({
          id: entry.id,
          label: entry.label,
          parentId: entry.category?.parentId ?? null,
          sortOrder: entry.category?.sortOrder ?? 0,
          icon: entry.category?.effectiveIcon ?? null,
          color: entry.category?.effectiveColor ?? null,
        })) ?? null
      }
      selected={selected
        .filter((column) => column.startsWith(COLUMN_PREFIX))
        .map((column) => column.slice(COLUMN_PREFIX.length))}
    />
  );
}
