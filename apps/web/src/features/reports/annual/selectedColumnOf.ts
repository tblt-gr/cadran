import type { CatalogueData } from './CatalogueColumnOptions';
import type { SelectedColumn } from './SelectedColumns';

/**
 * The column behind a selected id, for the picker and for any summary of the selection: indicators
 * and axes need no lookup, the others are the workspace's own entries. Null while those load.
 */
export function selectedColumnOf(
  id: string,
  catalogue: { data: CatalogueData | undefined; isError: boolean },
  unknownLabel: string,
): SelectedColumn | null {
  const [type = '', reference = ''] = id.split(':', 2);
  if (!id.includes(':') || type === 'axis') return { id, label: reference || id };
  if (!catalogue.data) {
    return catalogue.isError ? { id, label: unknownLabel } : null;
  }
  const entries =
    type === 'category'
      ? catalogue.data.categories
      : type === 'account'
        ? catalogue.data.accounts
        : catalogue.data.groups;
  const entry = entries.find((candidate) => candidate.id === reference);
  return entry
    ? { id, institution: entry.institution, label: entry.label, parentLabel: entry.parentLabel }
    : { id, label: unknownLabel };
}
