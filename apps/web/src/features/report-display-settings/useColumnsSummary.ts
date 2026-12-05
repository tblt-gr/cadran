import type { AnnualReportPreferences } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { useAnnualColumnLabel } from '@/features/reports/annual/columnLabel';
import { selectedColumnOf } from '@/features/reports/annual/selectedColumnOf';
import { useColumnCatalogue } from '@/features/reports/annual/useColumnCatalogue';

const NAMED_COLUMNS = 3;

/** "N colonnes affichées" with the first titles; null until every one of them is known. */
export function useColumnsSummary(preferences: AnnualReportPreferences | null): string | null {
  const { t } = useTranslation();
  const labelOf = useAnnualColumnLabel();
  const columns = preferences?.columns ?? [];
  const first = columns.slice(0, NAMED_COLUMNS);
  // Only the workspace's own entries need the catalogue.
  const catalogue = useColumnCatalogue(first.some((id) => /^(category|account|group):/.test(id)));

  if (!preferences) return null;
  const named = first.map((id) =>
    selectedColumnOf(id, catalogue, t('reports.annual.picker.unknown')),
  );
  if (named.some((column) => column === null)) return null;
  const labels = named.map((column) => labelOf(column!)).join(', ');

  return t('settings.interface.reports.columns', {
    count: columns.length,
    labels: columns.length > NAMED_COLUMNS ? `${labels}…` : labels,
  });
}
