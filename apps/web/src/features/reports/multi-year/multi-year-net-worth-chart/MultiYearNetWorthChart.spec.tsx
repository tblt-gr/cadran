import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import '@/i18n';
import { multiYearReport } from '@/features/reports/multi-year/multiYearFixtures';
import { annualReport } from '@/features/reports/annual/annualFixtures';
import {
  MultiYearNetWorthChart,
  NetWorthDataTable,
  netWorthAssetCode,
} from './MultiYearNetWorthChart';

afterEach(cleanup);

it('lists one row per year when no monthly detail is given', () => {
  render(<NetWorthDataTable report={multiYearReport} />);
  const table = screen.getByRole('table');
  expect(within(table).getAllByRole('columnheader')).toHaveLength(2);
  expect(within(table).getAllByRole('row').length).toBe(multiYearReport.years.length + 1);
});

it('reads the asset code of the net worth column when there is no monthly detail', () => {
  expect(netWorthAssetCode(undefined, multiYearReport)).toBe(
    multiYearReport.columns.find((column) => column.id === 'endNetWorth')?.assetCode ?? null,
  );
});

const emptied = {
  ...multiYearReport,
  years: multiYearReport.years.map((year, index) =>
    index === 1
      ? {
          ...year,
          cells: {
            ...year.cells,
            endNetWorth: {
              ...year.cells.endNetWorth!,
              value: null,
              reason: 'MISSING_VALUATION',
            },
          },
        }
      : year,
  ),
};

it('states why a year has no value', () => {
  render(<NetWorthDataTable report={emptied} />);
  const row = screen.getByRole('row', { name: /2025/ });
  expect(within(row).getByText('Valorisation manquante')).toBeTruthy();
  expect(within(row).getByTitle('Non calculable : Valorisation manquante')).toBeTruthy();
});

it('dates every monthly point and table row with its year', () => {
  const months = [2025, 2026].map((year) => ({
    ...annualReport,
    year,
    rows: annualReport.rows.map((row) => ({
      ...row,
      month: `${year}${row.month.slice(4)}`,
    })) as unknown as typeof annualReport.rows,
    charts: {
      ...annualReport.charts,
      netWorth: {
        ...annualReport.charts.netWorth,
        months: annualReport.charts.netWorth.months.map((point) => ({
          ...point,
          month: `${year}${point.month.slice(4)}`,
        })),
      },
    },
  }));
  render(
    <>
      <MultiYearNetWorthChart annualReports={months} report={multiYearReport} />
      <NetWorthDataTable annualReports={months} report={multiYearReport} />
    </>,
  );

  expect(screen.getByRole('rowheader', { name: 'janvier 2025' })).toBeTruthy();
  expect(screen.getByRole('rowheader', { name: 'janvier 2026' })).toBeTruthy();
  const axis = screen.getByRole('group', { name: 'Mois' });
  expect(axis.textContent).toContain('janvier 2025');
  expect(document.body.textContent).not.toMatch(/\d{4}-\d{2}/);
  expect(screen.getByRole('button', { name: /^janvier 2025, / })).toBeTruthy();
  const future = screen.getByRole('row', { name: /décembre 2026/ });
  expect(within(future).getByText('Mois à venir')).toBeTruthy();
});

it('labels a yearly point with its year', () => {
  render(<MultiYearNetWorthChart report={emptied} />);
  expect(screen.getByRole('button', { name: /^2024, / })).toBeTruthy();
  expect(screen.getByRole('group', { name: 'Année' }).textContent).toContain('2025');
});
