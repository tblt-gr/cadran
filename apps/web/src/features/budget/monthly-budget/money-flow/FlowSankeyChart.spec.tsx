import type { MonthlyFlow, MonthlyLedgerCategoryRow } from '@cadran/api-client';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from 'i18next';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useAmountPrivacy } from '@/hooks/use-amount-privacy';
import '@/i18n';
import { AMOUNT_MASK, setAmountsHidden } from '@/lib/amountPrivacy';
import { fillSlots } from '@/lib/default-colours';
import { buildExpenseBreakdown } from '@/features/budget/monthly-budget/expense-donut/expenseBreakdown';
import { sankeyGeometry } from './flowDrawing';
import { buildFlowModel } from './flowModel';
import { describeLink, drawNodes, tipLink, type FlowContext } from './flowPresentation';
import { FlowSankeyChart } from './FlowSankeyChart';

const ID_HOME = '11111111-1111-4111-8111-111111111111';
const ID_SALARY = '22222222-2222-4222-8222-222222222222';
const metric = (value: string) => ({ value, assetCode: 'EUR', reason: null });
const node = (
  id: string,
  columnIndex: number,
  kind: MonthlyFlow['nodes'][number]['kind'],
  label: string,
  categoryId: string | null = null,
  color: string | null = null,
) => ({ id, columnIndex, kind, label, categoryId, color });

const flow = {
  total: { income: metric('1000.00'), expenses: metric('400.00'), balance: metric('600.00') },
  nodes: [
    node('i:salary', 0, 'INCOME', 'Salaire', ID_SALARY),
    node('total', 1, 'TOTAL', 'Revenus'),
    node('e:home', 2, 'EXPENSE', 'Logement', ID_HOME, '#aa5500'),
    node('e:rent', 3, 'EXPENSE', 'Loyer'),
    node('savings', 2, 'SAVINGS', 'Épargne'),
  ],
  links: [
    { source: 'i:salary', target: 'total', amount: '1000.00' },
    { source: 'total', target: 'e:home', amount: '400.00' },
    { source: 'e:home', target: 'e:rent', amount: '400.00' },
    { source: 'total', target: 'savings', amount: '600.00' },
  ],
} as unknown as MonthlyFlow;

const context = (unit: FlowContext['unit'] = 'AMOUNT'): FlowContext => ({
  assetCode: 'EUR',
  axis: null,
  language: 'fr',
  period: { from: '2026-10-01', to: '2026-10-31' },
  t: i18n.t,
  unit,
});

function geometry(toggled: ReadonlySet<string>) {
  const model = buildFlowModel(flow, toggled);

  return sankeyGeometry(
    model,
    drawNodes(model, context()),
    '1000.00',
    describeLink(flow, context()),
    tipLink(flow, model, context()),
  );
}

/** The chart wired to its expansion state, as the card wires it. */
function Harness() {
  // The application renders again on a masking toggle; the harness subscribes in its place.
  useAmountPrivacy();
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  const drawing = geometry(toggled);

  return (
    <FlowSankeyChart
      columns={4}
      height={320}
      links={drawing.links}
      nodes={drawing.nodes}
      onToggle={(id) => setToggled((current) => new Set(current.has(id) ? [] : [id]))}
      showTransactions={(label) => `Transactions ${label}`}
      target={24}
      title="Flux"
      width={900}
    />
  );
}

const plain = (text: string | null) => (text ?? '').replace(/\s+/g, ' ');

afterEach(() => {
  cleanup();
  setAmountsHidden(false);
});

describe('sankey input', () => {
  it('indexes the links on the nodes, scales widths and describes each with its share', () => {
    const drawing = geometry(new Set());
    const index = (id: string) => drawing.nodes.findIndex((entry) => entry.id === id);

    expect(drawing.links).toHaveLength(flow.links.length);
    expect(index('i:salary')).toBeGreaterThanOrEqual(0);
    const home = drawing.links.find((link) => link.target === index('e:home'))!;
    expect(home.source).toBe(index('total'));
    expect(home.value).toBeCloseTo(0.4);
    expect(plain(home.description)).toBe('Revenus vers Logement : 400,00 €, 40,00 % des revenus');
    expect(drawing.nodes[index('savings')]!.color).toBe('var(--positive)');
    expect(drawing.nodes[index('e:home')]!.color).toBe('#AA5500');
    expect(drawing.nodes[index('e:home')]!.href).toContain('includeDescendants');
  });

  it('fills each node with one solid colour: its category, a meaning token or the neutral token', () => {
    const drawing = geometry(new Set());
    const fill = (id: string) => drawing.nodes.find((entry) => entry.id === id)!.color;

    expect(fill('e:home')).toBe('#AA5500');
    expect(fill('i:salary')).toBe('var(--accent)');
    expect(fill('savings')).toBe('var(--positive)');
    expect(fill('total')).toBe('var(--text-muted)');
  });

  it('takes the colour of the source for an income source and of the target for the others', () => {
    const drawing = geometry(new Set());
    const index = (id: string) => drawing.nodes.findIndex((entry) => entry.id === id);
    const into = (id: string) => drawing.links.find((link) => link.target === index(id))!;

    expect(into('e:home').color).toBe('#AA5500');
    expect(into('e:rent').color).toBe('var(--text-muted)');
    expect(into('savings').color).toBe('var(--positive)');
    expect(into('total').color).toBe('var(--accent)');
  });

  it('keeps the amount, or the share of the income, and the share of the parent for the tooltip', () => {
    const tips = (unit: FlowContext['unit']) => {
      const model = buildFlowModel(flow, new Set());

      return Object.fromEntries(
        drawNodes(model, context(unit)).map((entry) => [entry.id, entry.tip]),
      );
    };

    expect(tips('AMOUNT')['e:home']?.value).toMatch(/^400,00\s€$/);
    expect(tips('AMOUNT')['e:home']?.parentShare).toMatch(/^40,00\s% de Revenus$/);
    expect(tips('PERCENT')['e:home']?.value).toMatch(/^40,00\s%$/);
    expect(tips('PERCENT')['e:rent']?.parentShare).toMatch(/^100,00\s% de Logement$/);
    act(() => setAmountsHidden(true));
    expect(tips('AMOUNT')['e:home']?.value).toBe(AMOUNT_MASK);
    expect(tips('PERCENT')['e:home']?.value).toMatch(/^40,00\s%$/);
  });
});

describe('junction flag', () => {
  it('flags only the central total as the junction', () => {
    const model = buildFlowModel(flow, new Set());

    expect(
      Object.fromEntries(drawNodes(model, context()).map((entry) => [entry.id, entry.junction])),
    ).toEqual({
      'i:salary': false,
      total: true,
      'e:home': false,
      'e:rent': false,
      savings: false,
    });
  });
});

describe('FlowSankeyChart', () => {
  it('names nodes without their amount and draws no circle', async () => {
    const { container } = render(<Harness />);
    await screen.findByRole('button', { name: /^Logement/ });

    const texts = [...container.querySelectorAll('text')].map((text) => text.textContent);
    expect(texts).toContain('Logement');
    expect(texts.join('')).not.toMatch(/€/);
    expect(container.querySelector('circle')).toBeNull();
  });

  it('paints each bar solid and each link flat in the colour of its category, without gradient', async () => {
    const { container } = render(<Harness />);
    await screen.findByRole('button', { name: /^Logement/ });

    const home = container.querySelector('[data-flow-node="e:home"] rect:not([class*="hit"])')!;
    expect(home.getAttribute('fill')).toMatch(/^#/);
    expect(home.getAttribute('stroke')).toBeNull();
    expect(container.querySelector('linearGradient, defs, stop')).toBeNull();
    expect(container.innerHTML).not.toContain('url(#');
    const bands = [...container.querySelectorAll('path[class*="band"]')];
    expect(bands).toHaveLength(4);
    for (const band of bands) expect(band.getAttribute('stroke')).toMatch(/^(#|var\()/);
    expect(
      container
        .querySelector('[aria-label^="Revenus vers Logement"] path[class*="band"]')
        ?.getAttribute('stroke'),
    ).toBe(home.getAttribute('fill'));
  });

  it('gives a category without colour the shared default of the donut', () => {
    const model = buildFlowModel(flow, new Set());
    const fills = Object.fromEntries(
      drawNodes(model, context()).map((entry) => [entry.id, entry.color]),
    );

    expect(fills['e:home']).toBe('#AA5500');
    expect(fills['i:salary']).toBe(fillSlots([null])[0]);
    expect(fills.savings).toBe('var(--positive)');
    expect(fills.total).toBe('var(--text-muted)');
  });

  it('shows the name, the figure and the share of the parent on hover and on focus, then hides them', async () => {
    const { container } = render(<Harness />);
    const button = await screen.findByRole('button', { name: /^Logement/ });
    const link = screen.getByRole('img', { name: /^Revenus vers Épargne/ });
    expect(container.querySelector('[role="tooltip"]')).toBeNull();

    fireEvent.mouseMove(link, { clientX: 10, clientY: 10 });
    expect(plain(container.querySelector('[role="tooltip"]')?.textContent ?? '')).toMatch(
      /^Revenus vers Épargne600,00 €60,00 % de Revenus$/,
    );
    fireEvent.mouseLeave(link);
    expect(container.querySelector('[role="tooltip"]')).toBeNull();

    fireEvent.mouseMove(button, { clientX: 10, clientY: 10 });
    expect(plain(container.querySelector('[role="tooltip"]')?.textContent ?? '')).toMatch(
      /^Logement400,00 €40,00 % de Revenus$/,
    );
    fireEvent.mouseLeave(button);
    fireEvent.focus(link);
    expect(container.querySelector('[role="tooltip"]')).not.toBeNull();
    fireEvent.blur(link);
    expect(container.querySelector('[role="tooltip"]')).toBeNull();
    expect(link.getAttribute('tabindex')).toBe('0');
  });

  it('draws the total as an unnamed, valueless and inert junction bar', async () => {
    const { container } = render(<Harness />);
    await screen.findByRole('button', { name: /^Logement/ });

    expect(screen.queryByText('Revenus')).toBeNull();
    const bars = container.querySelectorAll('g[aria-hidden="true"] > rect');
    expect(bars).toHaveLength(1);
    expect(bars[0]?.parentElement?.querySelector('text')).toBeNull();
    expect(bars[0]?.closest('[role="button"], a, [tabindex]')).toBeNull();
  });

  it('masks the node names and descriptions as soon as amounts are hidden', async () => {
    render(<Harness />);
    await screen.findByRole('button', { name: /^Logement/ });

    act(() => setAmountsHidden(true));

    expect(screen.getByRole('button', { name: /^Logement/ }).getAttribute('aria-label')).toContain(
      AMOUNT_MASK,
    );
  });

  it('links a category to its transactions and names every node that is not a control', async () => {
    render(<Harness />);

    const anchor = await screen.findByRole('link', { name: 'Transactions Logement' });
    expect(anchor.getAttribute('href')).toContain(ID_HOME);
    expect(screen.getByRole('img', { name: /^Épargne/ }).getAttribute('tabindex')).toBe('0');
  });

  it('puts the sources first, then the unnamed junction, and the savings in the column of the level 1 categories', async () => {
    const { container } = render(<Harness />);
    await screen.findByRole('button', { name: /^Logement/ });
    const x = (name: string) =>
      Number(
        [...container.querySelectorAll('text')]
          .find((text) => text.textContent?.endsWith(name))
          ?.getAttribute('x'),
      );

    expect(x('Salaire')).toBeLessThan(x('Épargne'));
    // An expandable node's label sits further from its box than a plain one.
    const box = (id: string) => x(id) - (id === 'Logement' ? 24 / 2 + 2 + 5 : 10 + 6);
    expect(box('Épargne')).toBeCloseTo(box('Logement'));
    expect(x('Loyer')).toBeGreaterThan(x('Épargne'));
  });

  it('collapses and expands with Enter and keeps focus on the pressed node', async () => {
    render(<Harness />);
    const button = await screen.findByRole('button', { name: /^Logement/ });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(/Loyer/)).toBeTruthy();

    button.focus();
    fireEvent.keyDown(button, { key: 'Enter' });

    await waitFor(() => expect(screen.queryByText(/Loyer/)).toBeNull());
    await waitFor(() => {
      const pressed = screen.getByRole('button', { name: /^Logement/ });
      expect(pressed.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(pressed);
    });

    fireEvent.keyDown(document.activeElement!, { key: ' ' });
    expect(await screen.findByText(/Loyer/)).toBeTruthy();
  });
});

describe('colours shared with the expense donut', () => {
  const ID_FOOD = '33333333-3333-4333-8333-333333333333';
  const ID_FUN = '44444444-4444-4444-8444-444444444444';
  /** The server resolves each effective colour once, parent inheritance included: Loyer inherits its parent's. */
  const chosen: Record<string, string | null> = {
    [ID_HOME]: '#AA5500',
    [ID_FOOD]: '#33CC99',
    [ID_FUN]: null,
  };
  const ledgerRow = (id: string, label: string, value: string): MonthlyLedgerCategoryRow =>
    ({
      archived: false,
      budgetIncluded: true,
      color: chosen[id] ?? null,
      hasMovements: true,
      icon: null,
      id,
      label,
      movementCount: 1,
      pendingAmount: null,
      pendingCount: 0,
      total: { assetCode: 'EUR', reason: null, value },
    }) as MonthlyLedgerCategoryRow;

  it('gives every chosen category the very colour of its donut slice, and the same default when it has none', () => {
    const shared = {
      ...flow,
      nodes: [
        node('i:salary', 0, 'INCOME', 'Salaire', ID_SALARY),
        node('total', 1, 'TOTAL', 'Revenus'),
        node('e:home', 2, 'EXPENSE', 'Logement', ID_HOME, chosen[ID_HOME]),
        node('e:food', 2, 'EXPENSE', 'Courses', ID_FOOD, chosen[ID_FOOD]),
        node('e:fun', 2, 'EXPENSE', 'Loisirs', ID_FUN, null),
      ],
      links: [
        { source: 'i:salary', target: 'total', amount: '1000.00' },
        { source: 'total', target: 'e:home', amount: '400.00' },
        { source: 'total', target: 'e:food', amount: '300.00' },
        { source: 'total', target: 'e:fun', amount: '100.00' },
      ],
    } as unknown as MonthlyFlow;
    const drawn = Object.fromEntries(
      drawNodes(buildFlowModel(shared, new Set()), context()).map((entry) => [
        entry.label,
        entry.color,
      ]),
    );
    const donut = buildExpenseBreakdown(
      [
        ledgerRow(ID_HOME, 'Logement', '400.00'),
        ledgerRow(ID_FOOD, 'Courses', '300.00'),
        ledgerRow(ID_FUN, 'Loisirs', '100.00'),
      ],
      'fr',
    );
    expect(donut.kind).toBe('ready');
    if (donut.kind !== 'ready') return;
    const fills = fillSlots(donut.slices.map((slice) => slice.color));
    const slices = Object.fromEntries(
      donut.slices.map((slice, index) => [slice.label, fills[index]]),
    );

    expect(drawn.Logement).toBe(slices.Logement);
    expect(drawn.Courses).toBe(slices.Courses);
    expect(drawn.Loisirs).toBe(slices.Loisirs);
    expect(drawn.Logement).toBe('#AA5500');
  });
});
