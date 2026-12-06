import type { FlowModel } from './flowModel';
import { decimalRatioForGeometry } from '@/lib/decimal';

/** What the chart needs to draw one node: all text is already formatted from server strings. */
export interface FlowDrawNode {
  id: string;
  label: string;
  /** Colour of the node: its category colour, or the meaning token of savings and deficit. */
  color: string | null;
  /** Canonical category colour, which the links toward the node take; null for a node without one. */
  linkColor: string | null;
  /** The figure written before the name, in the chosen unit; null when it cannot be read. */
  value: string | null;
  href: string | null;
  /** The central total: drawn as a thin unnamed bar, without value, name or click. */
  junction: boolean;
  expandable: boolean;
  open: boolean;
  /** "label, amount, share" as read by the accessible name. */
  description: string;
}

export interface FlowDrawLink {
  source: number;
  target: number;
  /** Width in the chart's own unit: a bounded ratio, for geometry only. */
  value: number;
  /** The colour of the target node, null for the neutral token. */
  color: string | null;
  description: string;
}

const MIN_GEOMETRY = 0.0005;

/** Indexes nodes and links the way the Sankey layout expects them. */
export function sankeyGeometry(
  model: FlowModel,
  nodes: readonly FlowDrawNode[],
  reference: string,
  describeLink: (link: FlowModel['links'][number]) => string,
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
      color: nodes[target]?.linkColor ?? null,
      description: describeLink(link),
    });
  }

  return { nodes: [...nodes], links };
}
