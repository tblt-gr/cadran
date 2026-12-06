import type { FocusEvent, KeyboardEvent, MouseEvent } from 'react';
import { handleClientNavigation } from '@/hooks/use-client-navigation';
import type { FlowDrawNode } from './flowDrawing';
import type { TipHandlers } from './FlowTooltip';
import styles from './FlowSankeyChart.module.css';

interface FlowNodeShapeProps {
  box: { x: number; y: number; width: number; height: number };
  chartWidth: number;
  columnGap: number;
  lastColumn: boolean;
  node: FlowDrawNode;
  onActivate: (event: KeyboardEvent) => void;
  onToggle: () => void;
  tip: TipHandlers;
  showTransactions: (label: string) => string;
  target: number;
}

const LABEL_GAP = 6;
/** Average width of a label character, to cut a name before it runs into the next column. */
const CHARACTER_WIDTH = 7;
const MIN_CHARACTERS = 3;

function shorten(label: string, room: number): string {
  const characters = Math.max(MIN_CHARACTERS, Math.floor(room / CHARACTER_WIDTH));

  return label.length > characters ? `${label.slice(0, characters - 1)}…` : label;
}

/**
 * One node: a solid bar in its colour, then its name only (the figure shows in the tooltip). The bar
 * is the expand button and the name the link to the transactions; both carry an invisible pointer target.
 */
export function FlowNodeShape({
  box,
  chartWidth,
  columnGap,
  lastColumn,
  node,
  onActivate,
  onToggle,
  showTransactions,
  target,
  tip,
}: FlowNodeShapeProps) {
  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  const labelX = node.expandable ? centerX + target / 2 + 2 : box.x + box.width + LABEL_GAP;
  const room = (lastColumn ? chartWidth : box.x + columnGap - target / 2) - labelX;
  // The name is cut to its room, and still reads in full as the accessible name.
  const text = shorten(node.label, room);
  if (node.junction) {
    return (
      <g aria-hidden="true">
        <rect
          className={styles.junction}
          height={Math.max(box.height, 1)}
          width={box.width}
          x={box.x}
          y={box.y}
        />
      </g>
    );
  }
  const rect = (
    <rect
      className={styles.node}
      height={Math.max(box.height, 1)}
      fill={node.color}
      width={box.width}
      x={box.x}
      y={box.y}
    />
  );
  const label = (
    <text className={styles.label} dominantBaseline="middle" x={labelX} y={centerY}>
      {text}
    </text>
  );

  const show = (event: MouseEvent | FocusEvent) => tip.show(node.tip, event);

  return (
    <g onBlur={tip.hide} onFocus={show} onMouseLeave={tip.hide} onMouseMove={show}>
      {node.expandable ? (
        <g
          aria-expanded={node.open}
          aria-label={node.description}
          className={styles.button}
          data-flow-node={node.id}
          onClick={onToggle}
          onKeyDown={onActivate}
          role="button"
          tabIndex={0}
        >
          <rect
            className={styles.hit}
            height={Math.max(box.height, target)}
            width={target}
            x={centerX - target / 2}
            y={centerY - Math.max(box.height, target) / 2}
          />
          {rect}
        </g>
      ) : node.href === null ? (
        <g aria-label={node.description} className={styles.focusable} role="img" tabIndex={0}>
          {rect}
        </g>
      ) : (
        rect
      )}
      {node.href === null ? (
        label
      ) : (
        <a
          aria-label={showTransactions(node.label)}
          className={styles.link}
          href={node.href}
          onClick={(event) => handleClientNavigation(event, node.href!)}
        >
          <rect
            className={styles.hit}
            height={target}
            width={Math.max(target, text.length * CHARACTER_WIDTH)}
            x={labelX}
            y={centerY - target / 2}
          />
          {label}
        </a>
      )}
    </g>
  );
}
