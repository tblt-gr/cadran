import { useTranslation } from 'react-i18next';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import {
  PERFORMANCE_COLUMN_IDS,
  shownColumns,
} from '@/features/portfolio/performance/performance-tab/performance-columns/performanceColumnChoice';
import styles from './PortfolioDisplaySettings.module.css';

interface AccountColumnsRowProps {
  /** `null` while the accounts load. */
  label: string | null;
  columns?: readonly string[];
  /** False while the stored choice is unknown: the count is a block, the button disabled. */
  loaded: boolean;
  /** Left out for a reader who may not change the choice. */
  onEdit?: () => void;
}

export function AccountColumnsRow({ label, columns, loaded, onEdit }: AccountColumnsRowProps) {
  const { t } = useTranslation();

  return (
    <li className={styles.account}>
      <div className={styles.text}>
        <p className={styles.label}>{label ?? <SkeletonBlock className={styles.block} />}</p>
        <p className={styles.summary}>
          {loaded ? (
            t('settings.interface.portfolio.summary', {
              count: shownColumns(columns).length,
              total: PERFORMANCE_COLUMN_IDS.length,
            })
          ) : (
            <SkeletonBlock className={styles.block} />
          )}
        </p>
      </div>
      {onEdit ? (
        <button
          aria-label={
            label === null
              ? undefined
              : t('settings.interface.portfolio.editAccount', { account: label })
          }
          className="secondary-action"
          disabled={!loaded}
          onClick={onEdit}
          type="button"
        >
          {t('settings.interface.portfolio.edit')}
        </button>
      ) : null}
    </li>
  );
}
