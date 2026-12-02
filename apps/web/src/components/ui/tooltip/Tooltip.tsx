import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './Tooltip.module.css';

interface TooltipProps {
  children: ReactNode;
  className?: string;
  /** Visible name only: the wrapped control keeps its own accessible name. */
  label: string;
}

interface Anchor {
  left: number;
  top: number;
}

/**
 * Shows a short name above the wrapped control on pointer hover and keyboard focus. It is drawn in
 * a portal at fixed coordinates, so a scrolling or clipping ancestor never hides it.
 */
export function Tooltip({ children, className, label }: TooltipProps) {
  const [anchor, setAnchor] = useState<Anchor | null>(null);

  function show(element: HTMLElement) {
    const rect = element.getBoundingClientRect();
    setAnchor({ left: rect.left + rect.width / 2, top: rect.top });
  }

  return (
    <span
      className={className}
      onBlur={() => setAnchor(null)}
      onFocus={(event) => show(event.currentTarget)}
      onMouseEnter={(event) => show(event.currentTarget)}
      onMouseLeave={() => setAnchor(null)}
    >
      {children}
      {anchor
        ? createPortal(
            <span
              aria-hidden="true"
              className={styles.tooltip}
              role="tooltip"
              style={{ left: anchor.left, top: anchor.top }}
            >
              {label}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
