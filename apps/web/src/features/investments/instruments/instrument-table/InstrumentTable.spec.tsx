import type { Instrument } from '@cadran/api-client';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import '@/i18n';
import { InstrumentTable } from './InstrumentTable';

afterEach(cleanup);

const instrument: Instrument = {
  id: '00000000-0000-7000-8000-000000000001',
  name: 'ETF Monde',
  isin: 'FR0000120271',
  ticker: 'CW8',
  venueMic: 'XPAR',
  instrumentType: 'ETF',
  assetClass: 'EQUITY',
  region: 'WORLD',
  currencyCode: 'EUR',
  quantityPrecision: 6,
  pricePrecision: 4,
  source: 'MANUAL',
  reviewed: true,
  reviewedAt: '2026-01-01T00:00:00+00:00',
  status: 'ACTIVE',
  used: false,
  version: 1,
};

it('reads identity, class and status first and keeps the identifiers under the name', () => {
  render(<InstrumentTable items={[instrument]} onEdit={vi.fn()} onStatus={vi.fn()} />);

  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
    'Nom',
    'Type',
    'Région',
    'Statut',
    '',
  ]);
  const row = within(screen.getByRole('row', { name: /ETF Monde/ }));
  expect(row.getByText('FR0000120271 · CW8')).toBeTruthy();
  expect(row.getByText('Actions')).toBeTruthy();
  expect(row.getByText('EUR')).toBeTruthy();
  expect(row.getByText('Actif')).toBeTruthy();
});

it('says when an instrument has no identifier or class instead of leaving a blank', () => {
  render(
    <InstrumentTable
      items={[{ ...instrument, isin: null, ticker: null, assetClass: null, region: null }]}
      onEdit={vi.fn()}
      onStatus={vi.fn()}
    />,
  );

  expect(screen.getByText('Aucun identifiant')).toBeTruthy();
  expect(screen.getByText('Classe non renseignée')).toBeTruthy();
  expect(screen.getByText('Non renseignée')).toBeTruthy();
});

it('mirrors the loaded table while pending: same headings, no value', () => {
  const shape = (table: HTMLElement) =>
    [...table.querySelector('tbody tr')!.children].map(
      (cell) =>
        `${cell.tagName}.${cell.className}.${cell.querySelectorAll(':scope > small').length}`,
    );
  const loaded = render(
    <InstrumentTable items={[instrument]} onEdit={vi.fn()} onStatus={vi.fn()} />,
  );
  const loadedHeadings = [...loaded.container.querySelectorAll('thead th')].map(
    (heading) => heading.outerHTML,
  );
  const loadedShape = shape(screen.getByRole('table'));
  cleanup();

  render(<InstrumentTable items={null} />);

  const skeleton = screen.getByTestId('instruments-skeleton');
  expect(skeleton.getAttribute('aria-busy')).toBe('true');
  expect(screen.getAllByRole('status').map((status) => status.textContent)).toEqual([
    'Chargement des instruments…',
  ]);
  expect([...skeleton.querySelectorAll('thead th')].map((heading) => heading.outerHTML)).toEqual(
    loadedHeadings,
  );
  expect(shape(skeleton.querySelector('table')!)).toEqual(loadedShape);
  expect(skeleton.querySelectorAll('tbody tr')).toHaveLength(8);
  expect(skeleton.querySelector('tbody')!.textContent).toBe('');
});
