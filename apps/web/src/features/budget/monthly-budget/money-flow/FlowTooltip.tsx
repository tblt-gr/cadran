import type { FocusEvent, MouseEvent } from 'react';
import type { FlowTip } from './flowDrawing';
import styles from './FlowTooltip.module.css';

/** Where the tooltip sits, in pixels of the chart box. */
export interface TipAnchor {
  x: number;
  y: number;
}

export interface TipHandlers {
  hide: () => void;
  show: (tip: FlowTip, event: MouseEvent | FocusEvent) => void;
}

interface FlowTooltipProps {
  anchor: TipAnchor;
  /** Width of the chart box, so the tooltip never leaves it. */
  boundary: number;
  tip: FlowTip;
}

const HALF_WIDTH = 110;

/**
 * The name, the figure in the chosen unit and the share of the parent of a node or of a link, above
 * the pointer or the focused element. The same words are the accessible names, so it is not read twice.
 */
export function FlowTooltip({ anchor, boundary, tip }: FlowTooltipProps) {
  const left = Math.min(
    Math.max(anchor.x, HALF_WIDTH),
    Math.max(boundary - HALF_WIDTH, HALF_WIDTH),
  );

  return (
    <div
      aria-hidden="true"
      className={styles.tooltip}
      role="tooltip"
      style={{ left, top: anchor.y }}
    >
      <strong className={styles.name}>{tip.name}</strong>
      {tip.value === null ? null : <span className={`money ${styles.value}`}>{tip.value}</span>}
      {tip.parentShare === null ? null : <span className={styles.parent}>{tip.parentShare}</span>}
    </div>
  );
}
