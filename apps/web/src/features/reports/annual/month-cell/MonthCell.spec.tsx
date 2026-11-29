import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import '@/i18n';
import { goalEvaluation } from '@/features/goals/goal-mark/goalEvaluationFixtures';
import { annualReport } from '@/features/reports/annual/annualFixtures';
import { MonthCell } from './MonthCell';

const column = annualReport.columns[0]!;
const cell = { value: '2000.50', reason: null };

afterEach(cleanup);

it.each([
  ['FUTURE', 'À venir'],
  ['NO_DATA', 'Aucune donnée'],
] as const)('shows a %s month as empty, with no link and no mark', (state, label) => {
  render(
    <MonthCell
      cell={cell}
      column={column}
      marks={[goalEvaluation()]}
      month="2026-04"
      state={state}
    />,
  );
  expect(screen.getByRole('img', { name: label })).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
});

it('links the value of a month to its source', () => {
  render(<MonthCell cell={cell} column={column} marks={[]} month="2026-04" state="COMPLETE" />);
  const link = screen.getByRole('link');
  expect(link.textContent).toMatch(/2\s000,50\s€/);
  expect(link.getAttribute('href')).toContain('2026/04');
  expect(screen.queryByRole('button')).toBeNull();
});

it.each([{ value: null, reason: 'UNKNOWN_REASON' }, undefined])(
  'never shows zero for the cell %o that is not calculable, and keeps its reason hidden',
  (missing) => {
    const { container } = render(
      <MonthCell cell={missing} column={column} marks={[]} month="2026-04" state="COMPLETE" />,
    );
    expect(screen.getByRole('img', { name: 'Non calculable' }).textContent).toBe('-');
    if (missing) {
      expect(screen.getByText('UNKNOWN_REASON').className).toContain('sr-only');
    }
    expect(container.textContent).not.toMatch(/0/);
    expect(screen.queryByRole('link')).toBeNull();
  },
);

it('marks a value that carries a goal and offers its explanation', () => {
  const { container } = render(
    <MonthCell
      cell={cell}
      column={column}
      marks={[goalEvaluation()]}
      month="2026-04"
      state="COMPLETE"
    />,
  );
  expect(container.querySelector('[data-tone] a')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Essentiel/ })).toBeTruthy();
});
