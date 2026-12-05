import { useTranslation } from 'react-i18next';
import { lineColumns } from '@/features/portfolio/performance/performance-tab/lineColumns';
import styles from './PerformanceColumns.module.css';

/** One checkbox per performance column. A table needs one: the last checked stays checked. */
export function PerformanceColumnsForm({
  selected,
  onChange,
}: {
  selected: readonly string[];
  onChange: (next: readonly string[]) => void;
}) {
  const { t } = useTranslation();

  return (
    <ul className={styles.choices}>
      {lineColumns.map((column) => {
        const checked = selected.includes(column.id);

        return (
          <li key={column.id}>
            <label>
              <input
                checked={checked}
                disabled={checked && selected.length === 1}
                onChange={() =>
                  onChange(
                    checked ? selected.filter((id) => id !== column.id) : [...selected, column.id],
                  )
                }
                type="checkbox"
              />
              <span>{t(column.label)}</span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
