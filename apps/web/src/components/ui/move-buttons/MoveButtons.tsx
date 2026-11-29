import type { Ref } from 'react';
import { Icon } from '@/components/ui/icon/Icon';
import styles from './MoveButtons.module.css';

interface MoveButtonsProps {
  upLabel: string;
  downLabel: string;
  /** A write is in flight. */
  disabled: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  upRef: Ref<HTMLButtonElement>;
  downRef: Ref<HTMLButtonElement>;
}

/** The pair of reordering controls of one row. */
export function MoveButtons({
  upLabel,
  downLabel,
  disabled,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  upRef,
  downRef,
}: MoveButtonsProps) {
  return (
    <>
      <button
        aria-label={upLabel}
        className={`icon-ghost ${styles.moveButton}`}
        disabled={disabled || !canMoveUp}
        onClick={onMoveUp}
        ref={upRef}
        title={upLabel}
        type="button"
      >
        <Icon name="arrow-up" />
      </button>
      <button
        aria-label={downLabel}
        className={`icon-ghost ${styles.moveButton}`}
        disabled={disabled || !canMoveDown}
        onClick={onMoveDown}
        ref={downRef}
        title={downLabel}
        type="button"
      >
        <Icon name="arrow-down" />
      </button>
    </>
  );
}
