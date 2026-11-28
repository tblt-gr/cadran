import { useRef, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useDialogOverlay } from '@/hooks/use-dialog-overlay';

interface DialogSurfaceProps {
  ariaLabel?: string;
  ariaLabelledBy?: string;
  backdropClassName: string;
  children: ReactNode;
  className: string;
  close: () => void;
  dismissOnBackdrop?: boolean;
  /** The control that opened the dialog; it takes the focus back on close. */
  returnFocus?: RefObject<HTMLElement | null>;
}

const onBackdrop = (event: MouseEvent) => event.target === event.currentTarget;

/** Portal, backdrop and `dialog` element shared by every modal surface. */
export function DialogSurface({
  ariaLabel,
  ariaLabelledBy,
  backdropClassName,
  children,
  className,
  close,
  dismissOnBackdrop = true,
  returnFocus,
}: DialogSurfaceProps) {
  const container = useDialogOverlay(close, returnFocus);
  const pressed = useRef(false);

  return createPortal(
    <div
      className={backdropClassName}
      // A click lands on the backdrop even when only one end of a drag was there, so both the
      // press and the release must have hit it: a text selection never discards an entry.
      onMouseDown={(event) => {
        pressed.current = onBackdrop(event);
      }}
      onMouseUp={(event) => {
        pressed.current &&= onBackdrop(event);
      }}
      onClick={(event) => {
        if (dismissOnBackdrop && pressed.current && onBackdrop(event)) close();
        pressed.current = false;
      }}
    >
      <section
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-modal="true"
        className={className}
        ref={container}
        role="dialog"
      >
        {children}
      </section>
    </div>,
    document.body,
  );
}
