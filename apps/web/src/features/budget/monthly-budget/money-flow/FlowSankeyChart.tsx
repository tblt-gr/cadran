import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { Sankey } from 'recharts';
import { legibleColour, useFlowPlate } from './flowColours';
import { FlowLink } from './FlowLink';
import { FlowNodeShape } from './FlowNodeShape';
import { FlowTooltip, type TipAnchor, type TipHandlers } from './FlowTooltip';
import type { FlowDrawLink, FlowDrawNode, FlowTip } from './flowDrawing';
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
  const container = useRef<HTMLDivElement>(null);
  const palette = useFlowPlate();
  const [shown, setShown] = useState<{ anchor: TipAnchor; tip: FlowTip } | null>(null);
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

  const toggle = (id: string) => {
    refocus.current = id;
    onToggle(id);
  };
  const activate = (event: KeyboardEvent, id: string) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    toggle(id);
  };

  const tip: TipHandlers = {
    hide: () => setShown(null),
    show: (content: FlowTip, event: MouseEvent | FocusEvent) => {
      const box = container.current?.getBoundingClientRect();
      if (box === undefined) return;
      if ('clientX' in event) {
        setShown({
          anchor: { x: event.clientX - box.left, y: event.clientY - box.top },
          tip: content,
        });

        return;
      }
      const focused = (event.target as Element).getBoundingClientRect();
      setShown({
        anchor: { x: focused.left + focused.width / 2 - box.left, y: focused.top - box.top },
        tip: content,
      });
    },
  };

  const renderLink = (props: LinkProps) => {
    const { sourceX, targetX, sourceY, targetY, sourceControlX, targetControlX } = props;
    const { index, linkWidth } = props;
    const link = links[index];
    const path = `M${sourceX},${sourceY}C${sourceControlX},${sourceY} ${targetControlX},${targetY} ${targetX},${targetY}`;

    const touches = (position: number | undefined) =>
      shown !== null && position !== undefined && nodes[position]?.tip.name === shown.tip.name;

    return (
      <FlowLink
        active={link !== undefined && (touches(link.source) || touches(link.target))}
        colour={legibleColour(link?.color ?? '', palette)}
        link={link}
        path={path}
        tip={tip}
        width={linkWidth}
      />
    );
  };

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
              node={{ ...node, color: legibleColour(node.color, palette) }}
              onActivate={(event) => activate(event, node.id)}
              onToggle={() => toggle(node.id)}
              showTransactions={showTransactions}
              target={target}
              tip={tip}
            />
          );
        }}
        nodePadding={target}
        nodeWidth={NODE_WIDTH}
        role="group"
        width={width}
      />
      {shown === null ? null : (
        <FlowTooltip anchor={shown.anchor} boundary={width} tip={shown.tip} />
      )}
    </div>
  );
}
