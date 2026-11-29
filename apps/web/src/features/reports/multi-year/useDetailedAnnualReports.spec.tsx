import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { annualReport } from '@/features/reports/annual/annualFixtures';
import { useDetailedAnnualReports } from './useDetailedAnnualReports';

const api = vi.hoisted(() => ({ readAnnualReport: vi.fn() }));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const ok = (year: number) => ({
  data: { ...annualReport, year },
  response: { ok: true, status: 200 },
});

function render(years: number[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  // A new array on every render, as the page builds one.
  return renderHook(() => useDetailedAnnualReports([...years]), { wrapper });
}

beforeEach(() => {
  api.readAnnualReport.mockReset();
  api.readAnnualReport.mockImplementation(({ path }: { path: { year: number } }) =>
    Promise.resolve(ok(path.year)),
  );
});

it('keeps the identity of the reports across an unrelated re-render', async () => {
  const { rerender, result } = render([2025, 2026]);
  await waitFor(() => expect(result.current.reports).not.toBeNull());
  const { reports } = result.current;
  rerender();
  expect(result.current.reports).toBe(reports);
  expect(reports?.map((report) => report.year)).toEqual([2025, 2026]);
});

it('stays null until every year has loaded', async () => {
  let release!: () => void;
  api.readAnnualReport.mockImplementation(({ path }: { path: { year: number } }) =>
    path.year === 2026
      ? new Promise((resolve) => {
          release = () => resolve(ok(2026));
        })
      : Promise.resolve(ok(path.year)),
  );
  const { result } = render([2025, 2026]);
  await waitFor(() => expect(result.current.results[0]?.data).toBeTruthy());
  expect(result.current).toMatchObject({ failed: false, pending: true, reports: null });
  release();
  await waitFor(() => expect(result.current.reports).toHaveLength(2));
});

it('reports a failure when a year errors and the others are loaded', async () => {
  api.readAnnualReport.mockImplementation(({ path }: { path: { year: number } }) =>
    Promise.resolve(
      path.year === 2026 ? { data: undefined, response: { ok: false, status: 500 } } : ok(2025),
    ),
  );
  const { result } = render([2025, 2026]);
  await waitFor(() => expect(result.current.pending).toBe(false));
  expect(result.current).toMatchObject({ failed: true, reports: null });
});

it('has no reports without any year', () => {
  expect(render([]).result.current).toMatchObject({ failed: false, reports: null });
});
