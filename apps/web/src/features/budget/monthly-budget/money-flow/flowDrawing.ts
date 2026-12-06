import type { FlowModel } from './flowModel';
import { decimalRatioForGeometry } from '@/lib/decimal';

/** What the chart needs to draw one node: all text is already formatted from server strings. */
export interface FlowDrawNode {
  id: string;
  label: string;
  /** The one solid fill of the node: its category colour, a meaning token, or the neutral token. */
  color: string;
  /** A source feeds the junction: its links take its own colour, the others take the colour they reach. */
  source: boolean;
  /** What the tooltip of the node shows; the label itself is the name only. */
  tip: FlowTip;
  href: string | null;
  /** The central total: drawn as a thin unnamed bar, without value, name or click. */
  junction: boolean;
  expandable: boolean;
  open: boolean;
  /** "label, amount, share" as read by the accessible name. */
  description: string;
}

/** The text of a tooltip: a name, the figure in the chosen unit and the share of its parent. */
export interface FlowTip {
  name: string;
  /** The amount or the share of the income, per the unit; null when it cannot be read. */
  value: string | null;
  /** "x % of <parent>", null when there is no parent or no figure. */
  parentShare: string | null;
}

export interface FlowDrawLink {
  source: number;
  target: number;
  /** Width in the chart's own unit: a bounded ratio, for geometry only. */
  value: number;
  /** The colour of the link: its source for an income source, its target otherwise. */
  color: string;
  description: string;
  tip: FlowTip;
}

const MIN_GEOMETRY = 0.0005;
/** A node or link without a colour of its own: neither a category nor a meaning. */
export const NEUTRAL_COLOUR = 'var(--text-muted)';

/** Indexes nodes and links the way the Sankey layout expects them. */
export function sankeyGeometry(
  model: FlowModel,
  nodes: readonly FlowDrawNode[],
  reference: string,
  describeLink: (link: FlowModel['links'][number]) => string,
  tipLink: (link: FlowModel['links'][number]) => FlowTip,
): { nodes: FlowDrawNode[]; links: FlowDrawLink[] } {
  const index = new Map(nodes.map((node, position) => [node.id, position]));
  const links: FlowDrawLink[] = [];
  for (const link of model.links) {
    const source = index.get(link.source);
    const target = index.get(link.target);
    if (source === undefined || target === undefined) continue;
    links.push({
      source,
      target,
      value: Math.max(decimalRatioForGeometry(link.amount, reference), MIN_GEOMETRY),
      color: (nodes[source]?.source ? nodes[source] : nodes[target])?.color ?? NEUTRAL_COLOUR,
      description: describeLink(link),
      tip: tipLink(link),
    });
  }

  return { nodes: [...nodes], links };
}
