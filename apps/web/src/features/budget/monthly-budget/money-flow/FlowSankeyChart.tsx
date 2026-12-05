import { useEffect, useRef, useState, type ComponentProps, type KeyboardEvent } from 'react';
import { Sankey } from 'recharts';
import { FlowNodeShape } from './FlowNodeShape';
import { FlowTooltip, type FlowTooltipAnchor } from './FlowTooltip';
import type { FlowDrawLink, FlowDrawNode } from './flowDrawing';
import styles from './FlowSankeyChart.module.css';

interface FlowSankeyChartProps {
  columns: number;
  height: number;
  links: FlowDrawLink[];
  nodes: FlowDrawNode[];
  onToggle: (id: string) => void;
  showTransactions: (label: string) => string;
  /** SVG pixels of a node's pointer target. */
  target: number;
  title: string;
  width: number;
}

type LinkProps = Parameters<
  Extract<ComponentProps<typeof Sankey>['link'], (props: never) => unknown>
>[0];

const NODE_WIDTH = 10;
/** Room kept on the right for the labels of the last column. */
const MAX_LABEL_MARGIN = 150;
const LABEL_MARGIN_SHARE = 0.22;

/**
 * The money flow as a Sankey. Widths are geometry only; every figure shown comes from the formatted
 * descriptions, and the same links are listed in the table under the card.
 */
export function FlowSankeyChart({
  columns,
  height,
  links,
  nodes,
  onToggle,
  showTransactions,
  target,
  title,
  width,
}: FlowSankeyChartProps) {
  // Only the position is kept: the text, which holds amounts, is read again at each render.
  const [anchor, setAnchor] = useState<FlowTooltipAnchor | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const refocus = useRef<string | null>(null);
  const margin = {
    top: target / 2,
    bottom: target / 2,
    left: target / 2,
    right: Math.min(MAX_LABEL_MARGIN, Math.round(width * LABEL_MARGIN_SHARE)),
  };
  const columnGap = (width - margin.left - margin.right - NODE_WIDTH) / Math.max(columns - 1, 1);

  // Expanding moves the nodes, which the layout draws anew: the pressed one takes focus back.
  useEffect(() => {
    if (refocus.current === null) return;
    requestAnimationFrame(() => {
      const id = refocus.current;
      refocus.current = null;
      if (id === null) return;
      container.current?.querySelector<SVGGElement>(`[data-flow-node="${id}"]`)?.focus();
    });
  });

  const hide = () => setAnchor(null);
  const toggle = (id: string) => {
    refocus.current = id;
    setAnchor(null);
    onToggle(id);
  };
  const activate = (event: KeyboardEvent, id: string) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    toggle(id);
  };

  const renderLink = (props: LinkProps) => {
    const { sourceX, targetX, sourceY, targetY, sourceControlX, targetControlX } = props;
    const { index, linkWidth } = props;
    const link = links[index];
    const path = `M${sourceX},${sourceY}C${sourceControlX},${sourceY} ${targetControlX},${targetY} ${targetX},${targetY}`;
    const show = () =>
      setAnchor({
        index,
        kind: 'link',
        x: (sourceX + targetX) / 2,
        y: (sourceY + targetY) / 2,
      });

    return (
      <g
        aria-label={link?.description}
        className={styles.flow}
        onBlur={hide}
        onFocus={show}
        onMouseEnter={show}
        onMouseLeave={hide}
        role="img"
        tabIndex={0}
      >
        <path className={styles.linkBase} d={path} strokeWidth={linkWidth} />
        <path
          className={styles.linkTint}
          d={path}
          stroke={nodes[link?.source ?? -1]?.color ?? 'var(--text-muted)'}
          strokeWidth={linkWidth}
        />
      </g>
    );
  };

  const tooltip =
    anchor === null
      ? undefined
      : (anchor.kind === 'node' ? nodes : links)[anchor.index]?.description;

  return (
    <div className={styles.chart} ref={container}>
      <Sankey
        accessibilityLayer={false}
        align="left"
        aria-label={title}
        data={{ nodes: nodes.map((node) => ({ name: node.label })), links }}
        height={height}
        iterations={32}
        link={renderLink}
        margin={margin}
        node={({ x, y, width: boxWidth, height: boxHeight, index }) => {
          const node = nodes[index];
          if (node === undefined) return <g />;

          return (
            <FlowNodeShape
              box={{ x, y, width: boxWidth, height: boxHeight }}
              chartWidth={width}
              columnGap={columnGap}
              lastColumn={x + boxWidth >= width - margin.right - 1}
              node={node}
              onActivate={(event) => activate(event, node.id)}
              onHide={hide}
              onShow={() => setAnchor({ index, kind: 'node', x: x + boxWidth / 2, y })}
              onToggle={() => toggle(node.id)}
              showTransactions={showTransactions}
              target={target}
            />
          );
        }}
        nodePadding={target}
        nodeWidth={NODE_WIDTH}
        role="group"
        width={width}
      />
      {anchor !== null && tooltip !== undefined ? (
        <FlowTooltip anchor={anchor} chartWidth={width} text={tooltip} />
      ) : null}
    </div>
  );
}
