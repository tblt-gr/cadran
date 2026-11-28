import { ActionMenu } from '@/components/ui/action-menu/ActionMenu';
import styles from './PerformanceColumns.module.css';
import { useTranslation } from 'react-i18next';
import { lineColumns } from '@/features/portfolio/performance/performance-tab/lineColumns';
import { usePersistedSelection } from '@/hooks/use-persisted-selection';

const columnIds = lineColumns.map((column) => column.id);

export function usePerformanceColumns(accountId: string) {
  const [selected, change] = usePersistedSelection(
    `cadran:performance-columns:v1:${accountId}`,
    columnIds,
    columnIds,
  );
  // A table needs at least one column: an empty stored choice shows them all.
  return { selected: selected.length ? selected : columnIds, change };
}

export function PerformanceColumns({
  selected,
  onChange,
  disabled = false,
}: {
  selected: readonly string[];
  onChange: (next: readonly string[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={styles.picker}>
      <ActionMenu
        label={t('portfolio.performance.columnsLabel')}
        triggerIcon="columns"
        triggerVariant="framed"
        disabled={disabled}
        items={lineColumns.map((column) => ({
          id: column.id,
          label: t(column.label),
          text: t(column.label),
          icon: 'columns',
          checked: selected.includes(column.id),
          disabled: selected.length === 1 && selected.includes(column.id),
          onSelect: () =>
            onChange(
              selected.includes(column.id)
                ? selected.filter((id) => id !== column.id)
                : [...selected, column.id],
            ),
        }))}
      />
    </div>
  );
}
