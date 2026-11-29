import { expect, it } from 'vitest';
import { annualReport } from '@/features/reports/annual/annualFixtures';
import { flowEntries, multiYearFlows } from '@/features/reports/multi-year/multiYearChartData';
import { multiYearReport } from '@/features/reports/multi-year/multiYearFixtures';

it('gives one entry per year, each in the asset of its year, when grouped by year', () => {
  const { entries, monthly } = multiYearFlows({
    annualReports: [annualReport],
    byYear: true,
    report: multiYearReport,
  });
  expect(monthly).toBe(false);
  expect(entries.map((entry) => entry.key)).toEqual(
    multiYearReport.years.map((year) => String(year.year)),
  );
  expect(entries[0]?.assetCode).toBe(multiYearReport.years[0]?.flows.assetCode);
  expect(entries[0]?.cashIncome).toEqual(multiYearReport.years[0]?.flows.cashIncome);
});

it('gives the months of the detailed range when not grouped by year', () => {
  const { entries, monthly } = multiYearFlows({
    annualReports: [annualReport],
    byYear: false,
    report: multiYearReport,
  });
  expect(monthly).toBe(true);
  expect(entries.map((entry) => entry.key)).toEqual(
    annualReport.charts.flows.months.map((month) => month.month),
  );
});

it('falls back to years without detailed reports', () => {
  expect(flowEntries(undefined)).toBeUndefined();
  expect(multiYearFlows({ byYear: false, report: multiYearReport }).monthly).toBe(false);
});
