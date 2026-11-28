import type { ReactNode } from 'react';
import { DialogSurface } from '@/components/ui/dialog-surface/DialogSurface';
import styles from './ModalSheet.module.css';

interface ModalSheetProps {
  ariaLabel: string;
  children: ReactNode;
  close: () => void;
}

export function ModalSheet({ ariaLabel, children, close }: ModalSheetProps) {
  return (
    <DialogSurface
      ariaLabel={ariaLabel}
      backdropClassName={styles.backdrop}
      className={styles.sheet}
      close={close}
    >
      {children}
    </DialogSurface>
  );
}
