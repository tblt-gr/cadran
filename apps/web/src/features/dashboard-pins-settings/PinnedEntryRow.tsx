import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { MoveButtons } from '@/components/ui/move-buttons/MoveButtons';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import type { MoveDirection } from '@/hooks/use-move-focus';
import type { Ref } from 'react';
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
}: PinnedEntryRowProps) {
  const { t } = useTranslation();
  const name = label ?? '';

  return (
    <li className={styles.entry}>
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
