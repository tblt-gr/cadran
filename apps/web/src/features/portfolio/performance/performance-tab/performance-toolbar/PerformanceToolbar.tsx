import { YearNavigator } from '@/features/portfolio/performance/performance-tab/year-navigator/YearNavigator';
import { PerformanceColumns } from '@/features/portfolio/performance/performance-tab/performance-columns/PerformanceColumns';
import styles from './PerformanceToolbar.module.css';

export function PerformanceToolbar({
  year,
  bounds,
  onYearChange,
  selected,
  onColumnsChange,
  columnsReady = true,
}: {
  year: number;
  bounds: { from: number; to: number; years: number[] } | null;
  onYearChange: (year: number) => void;
  selected: readonly string[];
  onColumnsChange: (selected: readonly string[]) => void;
  columnsReady?: boolean;
}) {
  return (
    <div className={styles.toolbar}>
      <YearNavigator year={year} bounds={bounds} onChange={onYearChange} />
      <PerformanceColumns
        selected={selected}
        onChange={onColumnsChange}
        disabled={!bounds || !columnsReady}
      />
    </div>
  );
}
