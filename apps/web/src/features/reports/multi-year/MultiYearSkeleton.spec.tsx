import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render as renderBare, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import '@/i18n';
import { MultiYearSkeleton } from './MultiYearSkeleton';

const render = (element: ReactElement) =>
  renderBare(<QueryClientProvider client={new QueryClient()}>{element}</QueryClientProvider>);

const text = (selector: string) =>
  [...document.querySelectorAll(selector)].map((node) => node.textContent);

describe('MultiYearSkeleton', () => {
  afterEach(cleanup);

  it('draws every section in the loaded order with the real captions and labels', () => {
    render(<MultiYearSkeleton range={{ from: 2024, to: 2026 }} />);

    const skeleton = screen.getByTestId('multi-year-report-skeleton');
    expect(skeleton.getAttribute('aria-busy')).toBe('true');
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(text('h2')).toEqual(['Rapport détaillé 2024-2026', 'Vue d’ensemble 2024-2026']);
    // The detailed cards, then the charts, then the overview.
    const headings = text('h2, h3');
    expect(headings.slice(-6)).toEqual([
      'Flux annuels',
      'Patrimoine net',
      'Vue d’ensemble 2024-2026',
      'Principales catégories de dépenses',
      'Répartition en fin de période',
      'Flux de la période',
    ]);
    expect(text('tbody th')).toEqual(['2024', '2025', '2026']);
    expect(document.querySelectorAll('thead th')).toHaveLength(5);
    const lists = skeleton.querySelectorAll('ul[aria-hidden="true"]');
    expect(lists[0]!.querySelectorAll(':scope > li')).toHaveLength(3);
    expect(lists[1]!.querySelector('h3')!.textContent).not.toBe('');
    expect(text('td').join('')).toBe('');
  });

  it('keeps the same sections while the range is unknown', () => {
    render(<MultiYearSkeleton range={null} />);

    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(document.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(text('tbody th').join('')).toBe('');
    expect(text('h2')[0]).toBe('');
    expect(text('h2')[1]).toBe('');
  });

  it('draws at most as many years as the selector can span', () => {
    render(<MultiYearSkeleton range={{ from: 1990, to: 2026 }} />);

    expect(document.querySelectorAll('tbody tr')).toHaveLength(15);
  });
});
