import type { MonthlyFlow } from '@cadran/api-client';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from 'i18next';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useAmountPrivacy } from '@/hooks/use-amount-privacy';
import '@/i18n';
import { AMOUNT_MASK, setAmountsHidden } from '@/lib/amountPrivacy';
import { sankeyGeometry } from './flowDrawing';
import { buildFlowModel } from './flowModel';
import { describeLink, drawNodes, type FlowContext } from './flowPresentation';
import { FlowSankeyChart } from './FlowSankeyChart';

const ID_HOME = '11111111-1111-4111-8111-111111111111';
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
    node('i:salary', 0, 'INCOME', 'Salaire'),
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

  it('colours each link with its target category and leaves the others neutral', () => {
    const drawing = geometry(new Set());
    const index = (id: string) => drawing.nodes.findIndex((entry) => entry.id === id);
    const into = (id: string) => drawing.links.find((link) => link.target === index(id))!;

    expect(into('e:home').color).toBe('#AA5500');
    expect(into('savings').color).toBeNull();
    expect(into('total').color).toBeNull();
  });

  it('writes the amount, or the share of the income, before each name', () => {
    const named = (unit: FlowContext['unit']) => {
      const model = buildFlowModel(flow, new Set());

      return drawNodes(model, context(unit)).map((entry) => [entry.id, entry.value]);
    };

    expect(Object.fromEntries(named('AMOUNT'))['e:home']).toMatch(/^400,00\s€$/);
    expect(Object.fromEntries(named('PERCENT'))['e:home']).toMatch(/^40,00\s%$/);
    act(() => setAmountsHidden(true));
    expect(Object.fromEntries(named('AMOUNT'))['e:home']).toBe(AMOUNT_MASK);
    expect(Object.fromEntries(named('PERCENT'))['e:home']).toMatch(/^40,00\s%$/);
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
  it('shows no tooltip and keeps every element unchanged under the pointer or the focus', async () => {
    const { container } = render(<Harness />);
    const button = await screen.findByRole('button', { name: /^Logement/ });
    const link = screen.getByRole('img', { name: /^Revenus vers Épargne/ });
    const before = container.innerHTML;

    for (const target of [button, link]) {
      fireEvent.mouseEnter(target);
      fireEvent.mouseOver(target);
      fireEvent.focus(target);
      expect(screen.queryByRole('tooltip', { hidden: true })).toBeNull();
      expect(container.innerHTML).toBe(before);
      fireEvent.mouseLeave(target);
      fireEvent.blur(target);
    }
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
