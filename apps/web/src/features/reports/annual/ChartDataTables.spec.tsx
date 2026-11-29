import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import '@/i18n';
import { FlowsDataTable } from './ChartDataTables';

afterEach(cleanup);

it('names the reason of a flow that is not calculable, in hidden text and in a tooltip', () => {
  const missing = { value: null, reason: 'UNKNOWN_REASON' };
  const { container } = render(
    <FlowsDataTable
      header="Année"
      rows={[
        {
          assetCode: 'EUR',
          cells: {
            cashIncome: { value: '100', reason: null },
            budgetExpenses: missing,
            budgetSurplus: missing,
          },
          key: '2025',
          label: '2025',
        },
      ]}
    />,
  );

  expect(screen.getAllByText('UNKNOWN_REASON')).toHaveLength(2);
  expect(screen.getAllByText('UNKNOWN_REASON')[0]?.className).toContain('sr-only');
  expect(container.querySelectorAll('[title="Non calculable : UNKNOWN_REASON"]')).toHaveLength(2);
  expect(screen.getByRole('row', { name: /^2025/ }).textContent).not.toMatch(/0,00\D*0,00/);
});
