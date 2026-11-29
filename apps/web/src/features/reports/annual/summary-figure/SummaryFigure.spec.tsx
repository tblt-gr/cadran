import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import '@/i18n';
import { goalEvaluation } from '@/features/goals/goal-mark/goalEvaluationFixtures';
import { annualReport } from '@/features/reports/annual/annualFixtures';
import { SummaryFigure } from './SummaryFigure';

const column = annualReport.columns[0]!;
const explain = 'Expliquer les agrégats : Revenus';

afterEach(cleanup);

function mount(props: Partial<ComponentProps<typeof SummaryFigure>> = {}) {
  const onExplain = vi.fn();
  const view = render(
    <SummaryFigure
      column={column}
      figure={{ value: '100', reason: null, month: null }}
      marks={[]}
      onExplain={onExplain}
      period="2026"
      rowId="total"
      {...props}
    />,
  );
  return { ...view, onExplain };
}

it('lets a total be explained', () => {
  const { onExplain } = mount();
  const button = screen.getByRole('button', { name: explain });
  expect(button.getAttribute('aria-haspopup')).toBe('dialog');
  fireEvent.click(button);
  expect(onExplain).toHaveBeenCalledWith(column.id);
});

it.each([
  [false, '100,00 € (janvier)'],
  [true, '100,00 € (janvier 2026)'],
])('names the month of an extreme, with its year when asked (%s)', (showYear, text) => {
  const { container } = mount({
    figure: { value: '100', reason: null, month: '2026-01' },
    rowId: 'minimum',
    showYear,
  });
  expect(container.textContent?.replace(/\s/g, ' ')).toBe(text);
  expect(screen.queryByRole('button')).toBeNull();
});

it('replaces the calculation button of a marked total by the goal one', () => {
  mount({ marks: [goalEvaluation()] });
  expect(screen.queryByRole('button', { name: explain })).toBeNull();
  expect(screen.getByRole('button', { name: /Essentiel/ })).toBeTruthy();
});

it('offers nothing to explain on a total that is not calculable', () => {
  const { container } = mount({ figure: { value: null, reason: 'UNKNOWN_REASON', month: null } });
  expect(screen.getByRole('img', { name: 'Non calculable' })).toBeTruthy();
  expect(screen.getByText('UNKNOWN_REASON').className).toContain('sr-only');
  expect(screen.queryByRole('button')).toBeNull();
  expect(container.textContent).not.toMatch(/0/);
});
