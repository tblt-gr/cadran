import { useId, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogSurface } from '@/components/ui/dialog-surface/DialogSurface';
import { Icon } from '@/components/ui/icon/Icon';
import { type ModalIntent } from './modalIntent';
import styles from './Modal.module.css';

// Editing dialogs use ModalForm so fields scroll without losing their native submit actions.
// Lay fields out with FormGrid, fold secondary fields in FormSection and finish with ModalActions.
interface ModalProps {
  children: ReactNode;
  close: () => void;
  intent: ModalIntent;
  eyebrow?: string;
  returnFocus?: RefObject<HTMLElement | null>;
  title: string;
  /** A wider dialog, for content laid out in two columns. */
  wide?: boolean;
  /** Keeps the full dialog height whatever the content, so switching tabs never resizes it. */
  tall?: boolean;
}

export function Modal({
  children,
  close,
  intent,
  returnFocus,
  title,
  eyebrow,
  wide = false,
  tall = false,
}: ModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const label = t(`modal.intents.${intent}`);

  return (
    <DialogSurface
      ariaLabelledBy={titleId}
      backdropClassName={styles.backdrop}
      className={[styles.modal, wide && styles.wide, tall && styles.tall].filter(Boolean).join(' ')}
      close={close}
      returnFocus={returnFocus}
    >
      <header className={styles.heading}>
        <div>
          <p>{eyebrow ?? label}</p>
          <h2 id={titleId}>{title}</h2>
        </div>
        <button
          aria-label={t('actions.close')}
          className="icon-ghost"
          onClick={close}
          type="button"
        >
          <Icon name="close" />
        </button>
      </header>
      <div className={styles.body}>{children}</div>
    </DialogSurface>
  );
}
