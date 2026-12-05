import styles from './FlowSankeyChart.module.css';

export interface FlowTooltipAnchor {
  index: number;
  kind: 'node' | 'link';
  x: number;
  y: number;
}

interface FlowTooltipProps {
  anchor: FlowTooltipAnchor;
  chartWidth: number;
  text: string;
}

/**
 * Label, exact amount and share of the hovered or focused element. Hidden from assistive technology:
 * the element already carries the same text as its accessible name. It opens towards the middle of
 * the chart, so it never leaves the card.
 */
export function FlowTooltip({ anchor, chartWidth, text }: FlowTooltipProps) {
  const leftHalf = anchor.x <= chartWidth / 2;

  return (
    <span
      aria-hidden="true"
      className={styles.tooltip}
      role="tooltip"
      style={
        leftHalf
          ? { left: anchor.x, top: anchor.y }
          : { right: chartWidth - anchor.x, top: anchor.y }
      }
    >
      {text}
    </span>
  );
}
