import type { FocusEvent, MouseEvent } from 'react';
import type { FlowDrawLink } from './flowDrawing';
import type { TipHandlers } from './FlowTooltip';
import styles from './FlowSankeyChart.module.css';

interface FlowLinkProps {
  /** The colour at the coloured end, already legible over the plate. */
  colour: string;
  /** Unique among the links of the page. */
  gradientId: string;
  link: FlowDrawLink | undefined;
  path: string;
  sourceX: number;
  targetX: number;
  tip: TipHandlers;
  width: number;
}

/**
 * One link: a band fading from fully transparent at its source to its colour at its target. A link
 * of no width draws nothing.
 */
export function FlowLink({
  colour,
  gradientId,
  link,
  path,
  sourceX,
  targetX,
  tip,
  width,
}: FlowLinkProps) {
  if (!(width > 0) || link === undefined) return null;
  const show = (event: MouseEvent | FocusEvent) => tip.show(link.tip, event);

  return (
    <g
      aria-label={link.description}
      className={styles.flow}
      onBlur={tip.hide}
      onFocus={show}
      onMouseLeave={tip.hide}
      onMouseMove={show}
      role="img"
      tabIndex={0}
    >
      <defs>
        <linearGradient
          gradientUnits="userSpaceOnUse"
          id={gradientId}
          x1={sourceX}
          x2={targetX}
          y1={0}
          y2={0}
        >
          <stop offset="0%" stopColor={colour} style={{ stopOpacity: 0 }} />
          <stop
            offset="100%"
            stopColor={colour}
            style={{ stopOpacity: 'var(--flow-link-opacity)' }}
          />
        </linearGradient>
      </defs>
      <path className={styles.halo} d={path} strokeWidth={width + 4} />
      <path className={styles.band} d={path} stroke={`url(#${gradientId})`} strokeWidth={width} />
    </g>
  );
}
