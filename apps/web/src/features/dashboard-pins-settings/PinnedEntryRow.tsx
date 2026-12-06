import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { MoveButtons } from '@/components/ui/move-buttons/MoveButtons';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import type { MoveDirection } from '@/hooks/use-move-focus';
import type { HTMLAttributes, Ref } from 'react';
import styles from './DashboardPinsCard.module.css';

interface PinnedEntryRowProps {
  /** `null` while the preferences load: the row keeps its controls, disabled. */
  label: string | null;
  disabled: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: MoveDirection) => void;
  onRemove: () => void;
  buttonRef: (direction: MoveDirection) => Ref<HTMLButtonElement>;
  /** Stable id of the card, read by the drag to find the row under the pointer. */
  id: string;
  /** Pointer and keyboard handlers of the drag handle. */
  handle: HTMLAttributes<HTMLButtonElement>;
  /** Marks the row being dragged and where it would land. */
  dragState: { dragging: boolean; drop: 'before' | 'after' | null };
  /** False when there is nothing to reorder. */
  draggable: boolean;
}

/** One pinned card of the settings list: its name, the keyboard-operable moves and the removal. */
export function PinnedEntryRow({
  label,
  disabled,
  canMoveUp,
  canMoveDown,
  onMove,
  onRemove,
  buttonRef,
  id,
  handle,
  dragState,
  draggable,
}: PinnedEntryRowProps) {
  const { t } = useTranslation();
  const name = label ?? '';

  return (
    <li
      className={styles.entry}
      data-dragging={dragState.dragging || undefined}
      data-drop-after={dragState.drop === 'after' || undefined}
      data-drop-before={dragState.drop === 'before' || undefined}
      data-reorder-id={id}
    >
      <button
        {...handle}
        aria-describedby="dashboard-pins-drag-help"
        aria-label={t('dashboard.pins.drag', { label: name })}
        className={`icon-ghost ${styles.handle}`}
        disabled={disabled || label === null || !draggable}
        type="button"
      >
        <Icon name="reorder" size={14} />
      </button>
      <span className={styles.entryLabel}>
        {label ?? <SkeletonBlock className={styles.labelBlock} />}
      </span>
      <MoveButtons
        canMoveDown={canMoveDown}
        canMoveUp={canMoveUp}
        disabled={disabled || label === null}
        downLabel={t('dashboard.pins.moveDown', { label: name })}
        downRef={buttonRef('down')}
        onMoveDown={() => onMove('down')}
        onMoveUp={() => onMove('up')}
        upLabel={t('dashboard.pins.moveUp', { label: name })}
        upRef={buttonRef('up')}
      />
      <button
        aria-label={t('dashboard.pins.removeCard', { label: name })}
        className="icon-ghost"
        disabled={disabled || label === null}
        onClick={onRemove}
        title={t('dashboard.pins.removeCard', { label: name })}
        type="button"
      >
        <Icon name="delete" />
      </button>
    </li>
  );
}
