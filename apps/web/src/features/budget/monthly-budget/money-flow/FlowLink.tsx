import type { FocusEvent, MouseEvent } from 'react';
import type { FlowDrawLink } from './flowDrawing';
import type { TipHandlers } from './FlowTooltip';
import styles from './FlowSankeyChart.module.css';

interface FlowLinkProps {
  /** Raised to the active opacity while a node it touches is hovered or focused. */
  active: boolean;
  /** The colour of its category, already legible over the plate: the same as its bar. */
  colour: string;
  link: FlowDrawLink | undefined;
  path: string;
  tip: TipHandlers;
  width: number;
}

/** One link: a flat band of its colour at the softened path opacity. A link of no width draws nothing. */
export function FlowLink({ active, colour, link, path, tip, width }: FlowLinkProps) {
  if (!(width > 0) || link === undefined) return null;
  const show = (event: MouseEvent | FocusEvent) => tip.show(link.tip, event);

  return (
    <g
      aria-label={link.description}
      className={active ? `${styles.flow} ${styles.active}` : styles.flow}
      onBlur={tip.hide}
      onFocus={show}
      onMouseLeave={tip.hide}
      onMouseMove={show}
      role="img"
      tabIndex={0}
    >
      <path className={styles.halo} d={path} strokeWidth={width + 4} />
      <path className={styles.band} d={path} stroke={colour} strokeWidth={width} />
    </g>
  );
}
