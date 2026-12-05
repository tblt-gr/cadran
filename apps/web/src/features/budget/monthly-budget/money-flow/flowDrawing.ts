import type { FlowModel } from './flowModel';
import { decimalRatioForGeometry } from '@/lib/decimal';

/** What the chart needs to draw one node: all text is already formatted from server strings. */
export interface FlowDrawNode {
  id: string;
  label: string;
  /** Canonical category colour, null for a node without one. */
  color: string | null;
  href: string | null;
  expandable: boolean;
  open: boolean;
  /** "label, amount, share" as read by the tooltip line and the accessible name. */
  description: string;
}

export interface FlowDrawLink {
  source: number;
  target: number;
  /** Width in the chart's own unit: a bounded ratio, for geometry only. */
  value: number;
  description: string;
}

const MIN_GEOMETRY = 0.0005;

/** Indexes nodes and links the way the Sankey layout expects them. */
export function sankeyGeometry(
  model: FlowModel,
  nodes: readonly FlowDrawNode[],
  reference: string,
  describeLink: (source: string, target: string, amount: string) => string,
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
      description: describeLink(link.source, link.target, link.amount),
    });
  }

  return { nodes: [...nodes], links };
}
