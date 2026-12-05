import type { TFunction } from 'i18next';
import type { MonthlyFlow, MonthlyFlowNode } from '@cadran/api-client';
import { canonicalCategoryColor } from '@/features/categories/category-color';
import { formatAmount } from '@/lib/decimal';
import { formatRatioPercentage } from '@/lib/formatRatioPercentage';
import type { BudgetAxis } from '@/features/budget/monthly-budget/budgetPeriod';
import { expenseTransactionsHref } from '@/features/budget/monthly-budget/expense-donut/expenseTransactionsHref';
import type { FlowDrawNode } from './flowDrawing';
import { shareOfIncome, type FlowModel, type FlowNodeModel } from './flowModel';

export interface FlowContext {
  assetCode: string | null;
  axis: BudgetAxis | null;
  language: string;
  period: { from: string; to: string };
  t: TFunction;
}

export function formatFlowAmount(amount: string | null, context: FlowContext): string | null {
  return amount === null || context.assetCode === null
    ? null
    : formatAmount(amount, context.assetCode, context.language);
}

/** Savings and deficit carry their meaning tokens; a category carries its validated colour. */
export function accentOf(node: MonthlyFlowNode): string | null {
  if (node.kind === 'SAVINGS') return 'var(--positive)';
  if (node.kind === 'DEFICIT') return 'var(--warning)';

  return canonicalCategoryColor(node.color);
}

/** "label, amount, share of the income": the text of the tooltip and of a node's name. */
function describeNode(entry: FlowNodeModel, context: FlowContext): string {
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
    href: nodeHref(entry, context),
    expandable: entry.hasChildren,
    open: entry.open,
    description: describeNode(entry, context),
  }));
}

export function describeLink(flow: MonthlyFlow, context: FlowContext) {
  const labels = new Map(flow.nodes.map((node) => [node.id, node.label]));

  return (source: string, target: string, amount: string): string => {
    const values = {
      amount: formatFlowAmount(amount, context) ?? amount,
      source: labels.get(source) ?? source,
      target: labels.get(target) ?? target,
    };
    const share = shareOfIncome(amount, flow.total.income.value);

    return share === null
      ? context.t('budget.monthly.flow.linkDescriptionNoShare', values)
      : context.t('budget.monthly.flow.linkDescription', {
          ...values,
          share: formatRatioPercentage(share, context.language),
        });
  };
}
