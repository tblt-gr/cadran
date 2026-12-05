import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { InterfacePreferences } from '@cadran/api-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { ProblemError } from '@/lib/apiRequest';
import { PortfolioDisplaySettings } from './PortfolioDisplaySettings';

const api = vi.hoisted(() => ({ getSession: vi.fn(), listAccounts: vi.fn() }));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const answer = (data: unknown, status = 200) =>
  Promise.resolve({
    ...(status === 200 ? { data } : { error: { status } }),
    response: new Response('{}', { status }),
  });
const account = (id: string, label: string, extra: object = {}) => ({
  id,
  label,
  kind: 'PORTFOLIO',
  valuationMode: 'PORTFOLIO',
  status: 'ACTIVE',
  ...extra,
});
const preferences: InterfacePreferences = {
  includeUpcoming: true,
  dashboardPins: [],
  amountsHidden: false,
  showEmptyTransferAccounts: false,
  showEmergencyFund: true,
  theme: 'dark',
  accent: 'platine',
  language: 'fr',
  performanceColumns: { a: ['gain', 'taxes'] },
  version: 1,
};

function renderSection(
  onChange = vi.fn().mockResolvedValue(undefined),
  value: InterfacePreferences | null = preferences,
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PortfolioDisplaySettings onChange={onChange} preferences={value} />
    </QueryClientProvider>,
  );
  return onChange;
}

beforeEach(() => {
  api.getSession.mockImplementation(() => answer({ workspace: { role: 'OWNER' } }));
  api.listAccounts.mockImplementation(() =>
    answer({
      items: [
        account('a', 'PEA'),
        account('b', 'Assurance-vie', { kind: 'INSURANCE_CONTRACT' }),
        account('c', 'Courant', { kind: 'CURRENT', valuationMode: 'TRANSACTIONS' }),
        account('d', 'Ancien', { status: 'ARCHIVED' }),
      ],
      total: 4,
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PortfolioDisplaySettings', () => {
  it('lists every investment account with its column count', async () => {
    renderSection();
    expect(await screen.findByText('2 colonnes sur 14')).toBeTruthy();
    expect(screen.getByText('14 colonnes sur 14')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('saves the columns of one account from the modal', async () => {
    const onChange = renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Modifier : colonnes de PEA' }));
    const dialog = screen.getByRole('dialog', { name: 'Colonnes de PEA' });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Taxes' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const patch = onChange.mock.calls[0]?.[0];
    expect(patch(preferences).performanceColumns).toEqual({ a: ['gain'] });
  });

  it('keeps the modal open and explains a conflict', async () => {
    const conflict = new ProblemError(
      { error: {}, response: new Response('{}', { status: 409 }) },
      'Interface preferences',
    );
    renderSection(vi.fn().mockRejectedValue(conflict));
    fireEvent.click(await screen.findByRole('button', { name: 'Modifier : colonnes de PEA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/modifié ailleurs/);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('shows rows with disabled buttons while loading, then an error with a retry', async () => {
    api.listAccounts.mockImplementation(() => answer(null, 500));
    renderSection(undefined, null);
    expect(
      screen.getAllByRole<HTMLButtonElement>('button', { name: 'Modifier' })[0]?.disabled,
    ).toBe(true);
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeTruthy();
  });
});
