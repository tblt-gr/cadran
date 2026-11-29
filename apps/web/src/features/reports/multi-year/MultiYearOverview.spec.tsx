import type { MultiYearTopExpenseCategories } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { annualReport } from '@/features/reports/annual/annualFixtures';
import { MultiYearOverview } from './MultiYearOverview';
import { multiYearReport } from './multiYearFixtures';

vi.mock('@/features/categories/useCategoryIdentities', () => ({
  useCategoryIdentities: () => ({ data: undefined }),
}));

function renderOverview(topExpenseCategories: MultiYearTopExpenseCategories) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MultiYearOverview
        from={2024}
        reports={[annualReport]}
        to={2026}
        topExpenseCategories={topExpenseCategories}
      />
    </QueryClientProvider>,
  );

  return screen.getByRole('region', { name: 'Principales catégories de dépenses' });
}

describe('MultiYearOverview', () => {
  afterEach(cleanup);

  it('draws the server categories and says when the range is partial', () => {
    const chart = renderOverview(multiYearReport.topExpenseCategories);

    expect(within(chart).getByText('Qualité : Partielle')).toBeTruthy();
    expect(chart.textContent).toContain('Loyer');
    expect(chart.textContent).toContain('Courses');
  });

  it('says nothing about quality when the range is complete', () => {
    const chart = renderOverview({ ...multiYearReport.topExpenseCategories, quality: 'COMPLETE' });

    expect(within(chart).queryByText(/Qualité/)).toBeNull();
  });

  it.each([
    ['MISSING_MONTH_VALUE', 'Mois manquant'],
    ['MIXED_ASSETS', 'Actifs mélangés'],
    ['ZERO_DENOMINATOR', 'Dépenses totales nulles'],
  ])('states why a range cannot be summed (%s) instead of a partial total', (reason, label) => {
    const chart = renderOverview({
      assetCode: null,
      items: [],
      other: null,
      reason,
      quality: 'PARTIAL',
    });

    expect(within(chart).getByText(`Non calculable : ${label}`)).toBeTruthy();
    expect(chart.textContent).not.toContain('Loyer');
  });
});
