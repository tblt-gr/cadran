import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { EuroFundPicker } from './EuroFundPicker';

const api = vi.hoisted(() => ({ listInstruments: vi.fn() }));
vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

const fund = { id: 'fund-1', name: 'Fonds euros', instrumentType: 'EURO_FUND', status: 'ACTIVE' };

function answer(items: unknown[], total: number) {
  api.listInstruments.mockImplementation(() =>
    Promise.resolve({
      data: { items, page: 1, pageSize: 50, total },
      response: new Response('{}', { status: 200 }),
    }),
  );
}

function renderPicker() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EuroFundPicker assetCode="EUR" disabled={false} onChange={vi.fn()} value="" />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('EuroFundPicker', () => {
  it('asks the server for euro funds only and offers all it answers', async () => {
    answer([fund], 1);
    renderPicker();

    expect(await screen.findByRole('option', { name: fund.name })).toBeTruthy();
    expect(api.listInstruments.mock.calls[0]?.[0].query).toEqual({
      currencyCode: 'EUR',
      instrumentType: 'EURO_FUND',
      q: undefined,
      status: 'all',
      pageSize: 50,
      page: 1,
    });
  });

  it('requests the second page of a longer list', async () => {
    answer([fund], 120);
    renderPicker();

    fireEvent.click(await screen.findByRole('button', { name: 'Suivant' }));

    await waitFor(() => expect(api.listInstruments.mock.lastCall?.[0].query.page).toBe(2));
  });

  it('says when there is no euro fund', async () => {
    answer([], 0);
    renderPicker();

    expect(await screen.findByText(/Aucun fonds en euros trouvé sur cette page/)).toBeTruthy();
  });
});
