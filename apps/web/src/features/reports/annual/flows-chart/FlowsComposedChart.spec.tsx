import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@/i18n';
import { FlowsComposedChart } from './FlowsComposedChart';

const line = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-box-size', () => ({
  useBoxSize: () => ({ ref: () => undefined, size: { width: 400, height: 220 } }),
}));
vi.mock('recharts', async (original) => {
  const actual = await original<typeof import('recharts')>();
  return {
    ...actual,
    Line: (props: Record<string, unknown>) => {
      line(props);
      return <actual.Line {...(props as object)} />;
    },
  };
});

const data = [
  { key: '2026-01', cashIncome: 1, budgetExpenses: -0.5, budgetSurplus: 0.5 },
  { key: '2026-02', cashIncome: 0.5, budgetExpenses: -0.25, budgetSurplus: 0.25 },
];

function mount() {
  return render(
    <FlowsComposedChart
      data={data}
      linesFor={(key) => [`Mois ${key}`, 'Revenus : 2 000,00 €']}
      tickFormatter={(key) => key}
      title="Flux"
    />,
  );
}

beforeEach(() => {
  line.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('draws two bar series and a surplus line under its title', () => {
  const { container } = mount();
  expect(container.querySelector('svg title')?.textContent).toBe('Flux');
  expect(container.querySelectorAll('.recharts-bar')).toHaveLength(2);
  expect(container.querySelector('.flow-bar-cashIncome')).toBeTruthy();
  expect(container.querySelector('.flow-bar-budgetExpenses')).toBeTruthy();
  expect(container.querySelectorAll('.recharts-line')).toHaveLength(1);
});

it('shows the exact lines of the focused bucket', async () => {
  mount();
  fireEvent.focus(screen.getByRole('img'));
  const tooltip = await screen.findByRole('status');
  expect([...tooltip.querySelectorAll('p')].map((item) => item.textContent)).toEqual([
    'Mois 2026-01',
    'Revenus : 2 000,00 €',
  ]);
});

it.each([
  [false, true],
  [true, false],
])('follows the reduced motion preference (%s)', (reduced, animated) => {
  vi.stubGlobal('matchMedia', () => ({
    matches: reduced,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  mount();
  expect(line.mock.lastCall?.[0]).toMatchObject({ isAnimationActive: animated });
});
