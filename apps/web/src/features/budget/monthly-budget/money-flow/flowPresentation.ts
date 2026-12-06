import type { TFunction } from 'i18next';
import type { MonthlyFlowNode } from '@cadran/api-client';
import { canonicalCategoryColor } from '@/features/categories/category-color';
import { fillSlots } from '@/lib/default-colours';
import { compareDecimals, decimalRatio, formatAmount, formatPercentDecimal } from '@/lib/decimal';
import { formatRatioPercentage, ratioToPercent } from '@/lib/formatRatioPercentage';
import type { BudgetAxis } from '@/features/budget/monthly-budget/budgetPeriod';
import {
  expenseTransactionsHref,
  uncategorizedTransactionsHref,
} from '@/features/budget/monthly-budget/expense-donut/expenseTransactionsHref';
import { NEUTRAL_COLOUR, type FlowDrawNode, type FlowTip } from './flowDrawing';
import { shareOfIncome, type FlowData, type FlowModel, type FlowNodeModel } from './flowModel';

/** The server id of the unsplit spending node; its refund source carries the `:refund` suffix. */
const UNCATEGORIZED_NODE_ID = 'e:uncategorized';
const SHARE_SCALE = 8;

export interface FlowContext {
  assetCode: string | null;
  axis: BudgetAxis | null;
  language: string;
  period: { from: string; to: string };
  t: TFunction;
  /** What a node's title shows before its name: its amount or its share of the income. */
  unit: FlowUnit;
}

export type FlowUnit = 'AMOUNT' | 'PERCENT';

export function formatFlowAmount(amount: string | null, context: FlowContext): string | null {
  return amount === null || context.assetCode === null
    ? null
    : formatAmount(amount, context.assetCode, context.language);
}

/** The figure written in a node's title, in the chosen unit; null when it cannot be read. */
export function nodeValue(entry: FlowNodeModel, context: FlowContext): string | null {
  if (context.unit === 'PERCENT') {
    // A share is not an amount: hiding the amounts leaves it readable, unlike the share of a description.
    return entry.share === null
      ? null
      : `${formatPercentDecimal(ratioToPercent(entry.share), context.language)} %`;
  }

  return formatFlowAmount(entry.amount, context);
}

/** Savings and deficit carry their meaning tokens; a category carries its validated colour. */
export function accentOf(node: MonthlyFlowNode): string | null {
  if (node.kind === 'SAVINGS') return 'var(--positive)';
  if (node.kind === 'DEFICIT') return 'var(--warning)';

  return canonicalCategoryColor(node.color);
}

/** Adds the sum over the period after an average. */
function withPeriodAmount(
  description: string,
  periodAmount: string | null | undefined,
  context: FlowContext,
): string {
  const total = formatFlowAmount(periodAmount ?? null, context);

  return total === null
    ? description
    : context.t('budget.monthly.flow.withPeriodAmount', { description, total });
}

/** "label, amount, share of the income": the accessible name of a node's name. */
function describeNode(entry: FlowNodeModel, context: FlowContext): string {
  return withPeriodAmount(describeNodeAmount(entry, context), entry.periodAmount, context);
}

function describeNodeAmount(entry: FlowNodeModel, context: FlowContext): string {
  const amount = formatFlowAmount(entry.amount, context);
  if (amount === null) return entry.node.label;
  if (entry.share === null) {
    return context.t('budget.monthly.flow.nodeDescriptionNoShare', {
      amount,
      label: entry.node.label,
    });
  }

  return context.t('budget.monthly.flow.nodeDescription', {
    amount,
    label: entry.node.label,
    share: formatRatioPercentage(entry.share, context.language),
  });
}

/** The transactions of a category over the month; a parent covers its sub-categories, its direct node does not. */
export function nodeHref(entry: FlowNodeModel, context: FlowContext): string | null {
  const { categoryId, id } = entry.node;
  if (id === UNCATEGORIZED_NODE_ID || id === `${UNCATEGORIZED_NODE_ID}:refund`)
    return uncategorizedTransactionsHref(context.period);
  if (categoryId === null) return null;
  const direct = id.endsWith(':direct');

  return expenseTransactionsHref(
    [categoryId],
    context.period,
    context.axis,
    entry.hasChildren && !direct,
  );
}

/** Nodes standing for no category: unsplit spending, the folded "Autres", the junction. */
function isNeutral(node: MonthlyFlowNode): boolean {
  return (
    node.kind === 'TOTAL' ||
    node.id.startsWith(UNCATEGORIZED_NODE_ID) ||
    node.id.startsWith('e:others:') ||
    (node.categoryId === null && node.kind !== 'SAVINGS' && node.kind !== 'DEFICIT')
  );
}

/** The fixed fill of a meaning or neutral node; null for a category, which the donut helper colours. */
function fixedFill(node: MonthlyFlowNode): string | null {
  if (node.kind === 'SAVINGS') return 'var(--positive)';
  if (node.kind === 'DEFICIT') return 'var(--warning)';
  if (isNeutral(node)) return NEUTRAL_COLOUR;

  return null;
}

/**
 * The one solid fill of each node: the meaning token of savings and deficit, the neutral token of a
 * node that is no category, else what the category donut would give it. The categories go through
 * the donut's own `fillSlots`: the chosen colour, otherwise the next shared default.
 */
function fillsOf(entries: readonly FlowNodeModel[]): string[] {
  const defaults = new Map<string, string>();
  // The donut hands out its defaults slice by slice, largest first: do the same per side, once per category.
  for (const kind of ['EXPENSE', 'INCOME']) {
    const seen = new Map<string, FlowNodeModel>();
    for (const entry of entries) {
      if (entry.node.kind !== kind || fixedFill(entry.node) !== null) continue;
      const key = entry.node.categoryId ?? entry.node.id;
      const known = seen.get(key);
      if (known === undefined || compareDecimals(entry.amount ?? '0', known.amount ?? '0') > 0) {
        seen.set(key, entry);
      }
    }
    const ordered = [...seen.entries()].sort(
      ([, left], [, right]) =>
        compareDecimals(right.amount ?? '0', left.amount ?? '0') ||
        left.node.label.localeCompare(right.node.label),
    );
    const slots = fillSlots(ordered.map(([, entry]) => canonicalCategoryColor(entry.node.color)));
    ordered.forEach(([key], index) => defaults.set(`${kind}:${key}`, slots[index]!));
  }

  return entries.map(
    ({ node }) =>
      fixedFill(node) ??
      defaults.get(`${node.kind}:${node.categoryId ?? node.id}`) ??
      NEUTRAL_COLOUR,
  );
}

/** The node that a node is a share of: the income for a source, else the node it flows from. */
function parentAmount(
  entry: FlowNodeModel,
  byId: ReadonlyMap<string, FlowNodeModel>,
  links: FlowModel['links'],
): string | null {
  if (entry.node.kind === 'INCOME' || entry.node.kind === 'DEFICIT') {
    return (
      byId.get(links.find((link) => link.source === entry.node.id)?.target ?? '')?.amount ?? null
    );
  }
  const incoming = links.find((link) => link.target === entry.node.id);

  return byId.get(incoming?.source ?? '')?.amount ?? null;
}

function parentShareText(
  amount: string | null,
  parent: string | null,
  parentLabel: string | null,
  context: FlowContext,
): string | null {
  if (
    amount === null ||
    parent === null ||
    parentLabel === null ||
    compareDecimals(parent, '0') <= 0
  )
    return null;

  return context.t('budget.monthly.flow.parentShare', {
    label: parentLabel,
    share: formatRatioPercentage(decimalRatio(amount, parent, SHARE_SCALE), context.language),
  });
}

export function drawNodes(model: FlowModel, context: FlowContext): FlowDrawNode[] {
  const byId = new Map(model.nodes.map((entry) => [entry.node.id, entry]));
  const fills = fillsOf(model.nodes);

  return model.nodes.map((entry, position) => {
    const parentId =
      entry.node.kind === 'INCOME' || entry.node.kind === 'DEFICIT'
        ? model.links.find((link) => link.source === entry.node.id)?.target
        : model.links.find((link) => link.target === entry.node.id)?.source;
    const parent = byId.get(parentId ?? '');
    // The junction has no name: a source is a share of the income it feeds.
    const parentLabel =
      parent?.node.kind === 'TOTAL'
        ? context.t('budget.monthly.flow.income')
        : (parent?.node.label ?? null);

    return {
      id: entry.node.id,
      label: entry.node.label,
      color: fills[position]!,
      source: entry.node.kind === 'INCOME' || entry.node.kind === 'DEFICIT',
      tip: {
        name: entry.node.label,
        value: nodeValue(entry, context),
        parentShare: parentShareText(
          entry.amount,
          parentAmount(entry, byId, model.links),
          parentLabel,
          context,
        ),
      },
      href: nodeHref(entry, context),
      junction: entry.node.kind === 'TOTAL',
      expandable: entry.hasChildren,
      open: entry.open,
      description: describeNode(entry, context),
    };
  });
}

/** The tooltip of a link: "source vers cible", its figure in the chosen unit, its share of its parent. */
export function tipLink(flow: FlowData, model: FlowModel, context: FlowContext) {
  const byId = new Map(model.nodes.map((entry) => [entry.node.id, entry]));
  const income = flow.total.income.value;

  return ({ source, target, amount }: FlowData['links'][number]): FlowTip => {
    const from = byId.get(source);
    const to = byId.get(target);
    const named = (entry: FlowNodeModel | undefined) =>
      entry === undefined
        ? ''
        : entry.node.kind === 'TOTAL'
          ? context.t('budget.monthly.flow.income')
          : entry.node.label;
    const fromSource = from?.node.kind === 'INCOME' || from?.node.kind === 'DEFICIT';
    const parent = fromSource ? income : (from?.amount ?? null);
    const parentLabel = fromSource ? context.t('budget.monthly.flow.income') : named(from);
    const share = shareOfIncome(amount, income);
    const value =
      context.unit === 'PERCENT'
        ? share === null
          ? null
          : `${formatPercentDecimal(ratioToPercent(share), context.language)} %`
        : formatFlowAmount(amount, context);

    return {
      name: context.t('budget.monthly.flow.linkName', { source: named(from), target: named(to) }),
      value,
      parentShare: parentShareText(amount, parent, parentLabel, context),
    };
  };
}

export function describeLink(flow: FlowData, context: FlowContext) {
  const labels = new Map(flow.nodes.map((node) => [node.id, node.label]));

  return ({ source, target, amount, periodAmount }: FlowData['links'][number]): string => {
    const values = {
      amount: formatFlowAmount(amount, context) ?? amount,
      source: labels.get(source) ?? source,
      target: labels.get(target) ?? target,
    };
    const share = shareOfIncome(amount, flow.total.income.value);
    const description =
      share === null
        ? context.t('budget.monthly.flow.linkDescriptionNoShare', values)
        : context.t('budget.monthly.flow.linkDescription', {
            ...values,
            share: formatRatioPercentage(share, context.language),
          });

    return withPeriodAmount(description, periodAmount, context);
  };
}
