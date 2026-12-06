import type { MonthlyFlow, MonthlyFlowNode, PeriodFlow } from '@cadran/api-client';
import { compareDecimals, decimalRatio } from '@/lib/decimal';

/** Expense levels drawn before the reader expands anything. */
const DEFAULT_EXPENSE_LEVELS = 3;
const SHARE_SCALE = 8;
/** The server id of the savings node, which its destination accounts hang from. */
const SAVINGS_ID = 'savings';

/**
 * What the diagram, the table and the list read of a flow, of a month or of a period. A period in
 * monthly average also carries the sums behind its averages.
 */
export interface FlowData {
  total: MonthlyFlow['total'] | PeriodFlow['total'];
  periodTotal?: PeriodFlow['periodTotal'];
  nodes: MonthlyFlow['nodes'];
  /** The transfers exceed the savings: the savings node is not split by destination account. */
  savingsTransfersExceed?: boolean;
  links: (MonthlyFlow['links'][number] & { periodAmount?: string | null })[];
  mergedCategories: (MonthlyFlow['mergedCategories'][number] & { periodAmount?: string | null })[];
}

export interface FlowNodeModel {
  node: MonthlyFlowNode;
  /** The exact figure of the node, as the server wrote it; null when it cannot be read. */
  amount: string | null;
  /** The sum behind a monthly average, null when `amount` is not one. */
  periodAmount: string | null;
  /** Exact share of the month's income, null without a positive income. */
  share: string | null;
  /** Depth under the central total (1 for a parent category), on both sides; 0 for the others. */
  level: number;
  hasChildren: boolean;
  open: boolean;
}

/** Exact share of the income, truncated; null without an amount or a positive income. */
export function shareOfIncome(amount: string | null, income: string | null): string | null {
  if (amount === null || income === null || compareDecimals(income, '0') <= 0) return null;

  return decimalRatio(amount, income, SHARE_SCALE);
}

export interface FlowModel {
  nodes: FlowNodeModel[];
  links: FlowData['links'];
}

function expenseOrder(
  id: string,
  children: ReadonlyMap<string, string[]>,
  byId: ReadonlyMap<string, FlowNodeModel>,
  out: FlowNodeModel[],
) {
  const model = byId.get(id);
  if (model === undefined) return;
  out.push(model);
  if (!model.open) return;
  for (const child of children.get(id) ?? []) expenseOrder(child, children, byId, out);
}

/**
 * The nodes and links to draw for an expansion state. Only structure is derived here: every figure
 * is a server string, and a share is an exact truncated ratio of two of them.
 * `toggled` holds the nodes whose default state (open above the third level) was flipped.
 */
export function buildFlowModel(flow: FlowData, toggled: ReadonlySet<string>): FlowModel {
  const income = flow.total.income.value;
  const total = flow.nodes.find((node) => node.kind === 'TOTAL');
  const outgoing = new Map<string, FlowData['links']>();
  const incoming = new Map<string, FlowData['links']>();
  for (const link of flow.links) {
    outgoing.set(link.source, [...(outgoing.get(link.source) ?? []), link]);
    incoming.set(link.target, [...(incoming.get(link.target) ?? []), link]);
  }
  const childIds = new Map<string, string[]>();
  for (const link of flow.links) {
    childIds.set(link.source, [...(childIds.get(link.source) ?? []), link.target]);
  }

  const linkOf = (node: MonthlyFlowNode) =>
    node.kind === 'INCOME' || node.kind === 'DEFICIT'
      ? outgoing.get(node.id)?.[0]
      : incoming.get(node.id)?.[0];
  // The central node is labelled "Revenus": it states the income, whatever feeds its width.
  const amountOf = (node: MonthlyFlowNode): string | null =>
    node.kind === 'TOTAL' ? income : (linkOf(node)?.amount ?? null);
  const periodAmountOf = (node: MonthlyFlowNode): string | null =>
    node.kind === 'TOTAL'
      ? (flow.periodTotal?.income.value ?? null)
      : (linkOf(node)?.periodAmount ?? null);

  const byId = new Map<string, FlowNodeModel>();
  for (const node of flow.nodes) {
    const level =
      total && (node.kind === 'EXPENSE' || node.kind === 'INCOME')
        ? Math.abs(node.columnIndex - total.columnIndex)
        : // A destination account sits one step under the savings.
          node.kind === 'SAVINGS' && incoming.get(node.id)?.[0]?.source === SAVINGS_ID
          ? 2
          : 0;
    const hasChildren = node.kind === 'EXPENSE' && (childIds.get(node.id)?.length ?? 0) > 0;
    const amount = amountOf(node);
    byId.set(node.id, {
      node,
      amount,
      periodAmount: periodAmountOf(node),
      share: shareOfIncome(amount, income),
      level,
      hasChildren,
      open: hasChildren && level < DEFAULT_EXPENSE_LEVELS !== toggled.has(node.id),
    });
  }

  // The sources come first, then the draw on savings, the total, and the savings with their accounts.
  const ordered: FlowNodeModel[] = [];
  for (const kind of ['INCOME', 'DEFICIT', 'TOTAL', 'SAVINGS'] as const) {
    for (const model of byId.values()) {
      if (model.node.kind === kind) ordered.push(model);
    }
  }
  if (total) {
    for (const child of childIds.get(total.id) ?? []) {
      if (byId.get(child)?.node.kind === 'EXPENSE') expenseOrder(child, childIds, byId, ordered);
    }
  }
  const visible = new Set(ordered.map((model) => model.node.id));

  return {
    nodes: ordered,
    links: flow.links.filter(
      (link) =>
        visible.has(link.source) &&
        visible.has(link.target) &&
        (byId.get(link.source)?.node.kind !== 'EXPENSE' || byId.get(link.source)?.open),
    ),
  };
}
