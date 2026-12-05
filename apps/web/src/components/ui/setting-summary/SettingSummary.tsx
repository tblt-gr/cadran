import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import styles from './SettingSummary.module.css';

interface SettingSummaryProps {
  /** `null` while the choice loads: the button stays real, only the summary is a block. */
  summary: string | null;
  actionLabel: string;
  disabled: boolean;
  /** Left out for a reader who may not change the choice. */
  onEdit?: () => void;
}

/** The current state of a choice edited elsewhere, with the button that opens its editor. */
export function SettingSummary({ summary, actionLabel, disabled, onEdit }: SettingSummaryProps) {
  return (
    <div aria-busy={summary === null || undefined} className={styles.setting}>
      <p className={styles.summary}>{summary ?? <SkeletonBlock className={styles.block} />}</p>
      {onEdit ? (
        <button className="secondary-action" disabled={disabled} onClick={onEdit} type="button">
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
