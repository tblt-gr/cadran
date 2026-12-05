import type { Holdings } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render as renderPlain, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import {
  allTotalHoldings,
  holdingsFixture,
  totalAccountSummary,
  unsplitAccount,
} from '@/features/investments/holdingsFixture';
import { HoldingsView } from './HoldingsView';

const api = vi.hoisted(() => ({ readHoldingsHistory: vi.fn(), listAccountGroups: vi.fn() }));
vi.mock('@cadran/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cadran/api-client')>()),
  ...api,
}));

// The history stays pending: these tests read the page around the chart, not the chart.
api.readHoldingsHistory.mockReturnValue(new Promise(() => undefined));
api.listAccountGroups.mockReturnValue(new Promise(() => undefined));

function render(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderPlain(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

afterEach(cleanup);

describe('HoldingsView', () => {
  const renderView = (holdings: Holdings, view: 'asset' | 'account' = 'asset') =>
    render(<HoldingsView holdings={holdings} onViewChange={vi.fn()} view={view} />);
  const follows = (a: Element, b: Element) =>
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;
  const notice = () => screen.getByText(/Assurance vie est valorisé en total/);
  const viewSwitch = () => screen.getByRole('group', { name: 'Affichage des positions' });

  it.each([
    ['without other warnings', [], null],
    ['with other warnings', [{ code: 'STALE_PRICES' as const, accountIds: [] }], '1 avis'],
  ])('explains unsplit accounts beside the value chart, %s', (_name, warnings, count) => {
    renderView(holdingsFixture({ items: [], warnings, unsplitAccounts: [unsplitAccount] }));

    expect(follows(viewSwitch(), notice())).toBeTruthy();
    expect(notice().closest('details')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Saisir une valorisation détaillée' }).closest('li'),
    ).toBe(notice().closest('li'));
    expect(screen.queryByText('Aucune position détenue')).toBeNull();
    expect(screen.queryByText(/^\d+ avis$/)?.textContent ?? null).toBe(count);
  });

  it.each([
    ['without other warnings', [], null],
    ['with other warnings', [{ code: 'STALE_PRICES' as const, accountIds: [] }], '1 avis'],
  ])('explains unsplit accounts under the value chart, %s', (_name, warnings, count) => {
    renderView(holdingsFixture({ warnings, unsplitAccounts: [unsplitAccount] }));

    const chart = screen.getByRole('heading', { name: 'Valeur de chaque actif dans le temps' });
    expect(follows(viewSwitch(), chart)).toBeTruthy();
    expect(follows(chart, notice())).toBeTruthy();
    expect(notice().closest('details')).toBeNull();
    expect(screen.queryByText(/^\d+ avis$/)?.textContent ?? null).toBe(count);
  });

  it('says nothing about unsplit accounts in the by-account view', () => {
    renderView(holdingsFixture({ warnings: [], unsplitAccounts: [unsplitAccount] }), 'account');

    expect(screen.queryByText(/est valorisé en total : ses titres/)).toBeNull();
    expect(screen.queryByText(/^\d+ avis$/)).toBeNull();
  });

  it('puts unsplit accounts in the place of the empty card when there is no account', () => {
    const base = holdingsFixture();
    renderView({
      ...base,
      items: [],
      accounts: [],
      warnings: [],
      unsplitAccounts: [unsplitAccount],
      totals: { ...base.totals, securitiesValue: null },
    });

    expect(notice().closest('details')).toBeNull();
    expect(screen.queryByText('Aucune position détenue')).toBeNull();
    expect(screen.queryByText(/^\d+ avis$/)).toBeNull();
  });

  it('shows the view switch above the empty card when accounts exist but no line', () => {
    const base = holdingsFixture();
    const render1 = (accounts: typeof base.accounts) =>
      render(
        <HoldingsView
          holdings={{ ...base, items: [], accounts, unsplitAccounts: [] }}
          onViewChange={vi.fn()}
          view="asset"
        />,
      );
    const { unmount } = render1(base.accounts);
    const group = screen.getByRole('group', { name: 'Affichage des positions' });
    expect(
      group.compareDocumentPosition(screen.getByText('Aucune position détenue')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    unmount();
    render1([]);
    expect(screen.queryByRole('group', { name: 'Affichage des positions' })).toBeNull();
  });

  it.each([
    ['accounts without any retained valuation', 'unvalued'],
    ['accounts valued as a total', 'total'],
  ])('keeps the view switch at the same place in both views with %s', (_name, kind) => {
    const base = allTotalHoldings();
    const holdings =
      kind === 'total'
        ? base
        : {
            ...base,
            totals: { ...base.totals, securitiesValue: null, totalValue: null },
            accounts: [{ ...totalAccountSummary, securitiesValue: null }],
            unsplitAccounts: [],
          };
    for (const view of ['asset', 'account'] as const) {
      const { unmount } = render(
        <HoldingsView holdings={holdings} onViewChange={vi.fn()} view={view} />,
      );
      const group = screen.getByRole('group', { name: 'Affichage des positions' });
      // The summary and the allocation stay above the switch, in both views.
      expect(follows(screen.getAllByText('Valeur des titres')[0]!, group)).toBeTruthy();
      expect(follows(screen.getByRole('heading', { name: 'Répartition' }), group)).toBeTruthy();
      unmount();
    }
  });
});
