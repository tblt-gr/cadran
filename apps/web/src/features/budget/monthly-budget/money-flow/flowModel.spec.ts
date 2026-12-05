import { describe, expect, it } from 'vitest';
import type { MonthlyFlow } from '@cadran/api-client';
import { buildFlowModel } from './flowModel';

const metric = (value: string | null) => ({ value, assetCode: 'EUR', reason: null });
const node = (id: string, column: number, kind: MonthlyFlow['nodes'][number]['kind']) => ({
  id,
  columnIndex: column,
  kind,
  label: id,
  color: null,
  categoryId: null,
});

/** income 1000 -> total -> a 400 -> b 300 -> c 200 -> d 200 (four levels), savings 600. */
const flow = {
  total: { income: metric('1000'), expenses: metric('400'), balance: metric('600') },
  nodes: [
    node('i', 0, 'INCOME'),
    node('total', 1, 'TOTAL'),
    node('a', 2, 'EXPENSE'),
    node('b', 3, 'EXPENSE'),
    node('c', 4, 'EXPENSE'),
    node('d', 5, 'EXPENSE'),
    node('savings', 2, 'SAVINGS'),
  ],
  links: [
    { source: 'i', target: 'total', amount: '1000' },
    { source: 'total', target: 'a', amount: '400' },
    { source: 'a', target: 'b', amount: '400' },
    { source: 'b', target: 'c', amount: '400' },
    { source: 'c', target: 'd', amount: '400' },
    { source: 'total', target: 'savings', amount: '600' },
  ],
} as unknown as MonthlyFlow;

describe('buildFlowModel', () => {
  it('stops at three expense levels by default and carries exact shares', () => {
    const model = buildFlowModel(flow, new Set());
    expect(model.nodes.map((entry) => entry.node.id)).toEqual([
      'i',
      'total',
      'savings',
      'a',
      'b',
      'c',
    ]);
    expect(model.links.some((link) => link.target === 'd')).toBe(false);
    expect(model.nodes.find((entry) => entry.node.id === 'a')?.share).toBe('0.40000000');
    expect(model.nodes.find((entry) => entry.node.id === 'c')?.hasChildren).toBe(true);
  });

  it('expands a node on demand and collapses an open one', () => {
    expect(buildFlowModel(flow, new Set(['c'])).nodes.map((entry) => entry.node.id)).toContain('d');
    const collapsed = buildFlowModel(flow, new Set(['a']));
    expect(collapsed.nodes.map((entry) => entry.node.id)).not.toContain('b');
    expect(collapsed.links.some((link) => link.source === 'a')).toBe(false);
  });

  it('states the income on the central node, even when savings are drawn on', () => {
    const deficit = {
      ...flow,
      total: { income: metric('100'), expenses: metric('400'), balance: metric('-300') },
      nodes: [...flow.nodes, node('deficit', 0, 'DEFICIT')],
      links: [...flow.links, { source: 'deficit', target: 'total', amount: '300' }],
    } as MonthlyFlow;
    expect(
      buildFlowModel(deficit, new Set()).nodes.find((e) => e.node.id === 'total')?.amount,
    ).toBe('100');
  });
});
