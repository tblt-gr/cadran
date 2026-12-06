import type { TFunction } from 'i18next';
import type { MonthlyFlowNode } from '@cadran/api-client';
import { canonicalCategoryColor } from '@/features/categories/category-color';
import { formatAmount, formatPercentDecimal } from '@/lib/decimal';
import { formatRatioPercentage, ratioToPercent } from '@/lib/formatRatioPercentage';
import type { BudgetAxis } from '@/features/budget/monthly-budget/budgetPeriod';
import {
  expenseTransactionsHref,
  uncategorizedTransactionsHref,
} from '@/features/budget/monthly-budget/expense-donut/expenseTransactionsHref';
import type { FlowDrawNode } from './flowDrawing';
import { shareOfIncome, type FlowData, type FlowModel, type FlowNodeModel } from './flowModel';

/** The server id of the unsplit spending node; its refund source carries the `:refund` suffix. */
const UNCATEGORIZED_NODE_ID = 'e:uncategorized';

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

export function drawNodes(model: FlowModel, context: FlowContext): FlowDrawNode[] {
  return model.nodes.map((entry) => ({
    id: entry.node.id,
    label: entry.node.label,
    color: accentOf(entry.node),
    linkColor: canonicalCategoryColor(entry.node.color),
    value: nodeValue(entry, context),
    href: nodeHref(entry, context),
    junction: entry.node.kind === 'TOTAL',
    expandable: entry.hasChildren,
    open: entry.open,
    description: describeNode(entry, context),
  }));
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
