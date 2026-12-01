import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { AppShell } from '@/components/layout/app-shell/AppShell';
import { AccountNavigation } from '@/features/accounts/account-detail/AccountNavigation';
import { useBreadcrumbAccount } from './BreadcrumbContext';

function AccountLabel({
  path,
  label,
  pending = false,
}: {
  path: string;
  label: string | null;
  pending?: boolean;
}) {
  useBreadcrumbAccount(path, label, pending);
  return null;
}

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});

const ACCOUNT_PATH = '/accounts/00000000-0000-7000-8000-000000000001';

const trailOf = () =>
  within(screen.getByRole('navigation', { name: 'Fil d’Ariane' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent?.replaceAll('/', '').trim());

describe('global breadcrumb', () => {
  it.each([
    ['/', ['Accueil']],
    ['/accounts', ['Accueil', 'Comptes']],
    ['/accounts/groups', ['Accueil', 'Comptes', 'Groupes']],
    ['/investments', ['Accueil', 'Investissements']],
    ['/investments/instruments', ['Accueil', 'Investissements', 'Instruments']],
    [
      '/investments/instruments/00000000-0000-7000-8000-000000000001',
      ['Accueil', 'Investissements', 'Instruments', 'Instrument'],
    ],
    ['/budget/transactions', ['Accueil', 'Budget', 'Transactions']],
    ['/budget/recurrences', ['Accueil', 'Budget', 'Récurrences']],
    ['/budget/categories', ['Accueil', 'Budget', 'Catégories']],
    ['/budget/rules', ['Accueil', 'Budget', 'Règles']],
    ['/categories/rules', ['Accueil', 'Budget', 'Règles']],
    ['/budget', ['Accueil', 'Budget']],
    ['/budget/2026/03', ['Accueil', 'Budget', '2026', 'Mars']],
    ['/budget/2026/3', ['Accueil', 'Budget', '2026', 'Mars']],
    ['/budget/2026/13', ['Accueil', 'Budget', '2026']],
    ['/budget/2026/-1', ['Accueil', 'Budget', '2026']],
    ['/accounts/not-a-uuid', ['Accueil', 'Page introuvable']],
    ['/budget/2026', ['Accueil', 'Budget', '2026', 'Rapport']],
    ['/budget/2026-03', ['Accueil', 'Page introuvable']],
    ['/reports', ['Accueil', 'Page introuvable']],
    ['/parameters/catalog', ['Accueil', 'Paramètres', 'Catalogue']],
    ['/parameters/product-models', ['Accueil', 'Paramètres', 'Modèles']],
    ['/parameters/interface', ['Accueil', 'Paramètres']],
    ['/parameters/profile', ['Accueil', 'Paramètres', 'Profil']],
    ['/parameters/metric-policy', ['Accueil', 'Paramètres', 'Politique d’indicateurs']],
    ['/unknown', ['Accueil', 'Page introuvable']],
    ['/budget/extra/path', ['Accueil', 'Page introuvable']],
  ])('shows the hierarchy on direct entry to %s', (path, labels) => {
    render(
      <AppShell path={path} setPath={vi.fn()}>
        <p>Content</p>
      </AppShell>,
    );
    const nav = screen.getByRole('navigation', { name: 'Fil d’Ariane' });
    expect(
      within(nav)
        .getAllByRole('listitem')
        .map((item) => item.textContent?.replaceAll('/', '').trim()),
    ).toEqual(labels);
    const current = nav.querySelector('[aria-current="page"]');
    expect(current?.textContent).toBe(labels.at(-1));
    expect(current?.tagName).toBe('SPAN');
    expect(within(nav).getByRole('list').tagName).toBe('OL');
  });

  it('opens Interface from the settings root of the breadcrumb', () => {
    render(
      <AppShell path="/parameters/profile" setPath={vi.fn()}>
        <p>Content</p>
      </AppShell>,
    );
    const nav = screen.getByRole('navigation', { name: 'Fil d’Ariane' });

    expect(within(nav).getByRole('link', { name: 'Paramètres' }).getAttribute('href')).toBe(
      '/parameters/interface',
    );
  });

  it('shows the instrument name under Investments and Instruments', () => {
    const path = '/investments/instruments/00000000-0000-7000-8000-000000000001';
    render(
      <AppShell path={path} setPath={vi.fn()}>
        <AccountLabel path={path} label="ETF Monde" />
      </AppShell>,
    );
    const nav = screen.getByRole('navigation', { name: 'Fil d’Ariane' });
    expect(within(nav).getByText('ETF Monde').getAttribute('aria-current')).toBe('page');
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/', '/investments', '/investments/instruments']);
  });

  it('hangs a portfolio under Comptes and keeps its name as the current page', () => {
    const navigate = vi.fn();
    render(
      <AppShell path="/portfolios/00000000-0000-7000-8000-000000000001" setPath={navigate}>
        <AccountLabel
          path="/portfolios/00000000-0000-7000-8000-000000000001"
          label="PEA personnel"
        />
      </AppShell>,
    );
    const nav = screen.getByRole('navigation', { name: 'Fil d’Ariane' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/', '/accounts']);
    expect(within(nav).getByText('PEA personnel').getAttribute('aria-current')).toBe('page');
    const parent = within(nav).getByRole('link', { name: 'Comptes' });
    fireEvent.click(parent);
    expect(navigate).toHaveBeenCalledWith('/accounts');
    expect(nav.querySelectorAll('[aria-hidden="true"]').length).toBe(2);
  });

  it('scopes labels to the current route and falls back safely after errors', () => {
    const view = (path: string, labelPath: string, label: string | null, pending = false) => (
      <AppShell path={path} setPath={vi.fn()}>
        <AccountLabel path={labelPath} label={label} pending={pending} />
      </AppShell>
    );
    const { rerender } = render(
      view(
        '/accounts/00000000-0000-7000-8000-000000000001',
        '/accounts/00000000-0000-7000-8000-000000000001',
        'Secret account',
      ),
    );
    expect(
      within(screen.getByRole('navigation', { name: 'Fil d’Ariane' }))
        .getByText('Secret account')
        .getAttribute('aria-current'),
    ).toBe('page');
    rerender(
      view(
        '/portfolios/00000000-0000-7000-8000-000000000002',
        '/accounts/00000000-0000-7000-8000-000000000001',
        'Secret account',
      ),
    );
    const nav = screen.getByRole('navigation', { name: 'Fil d’Ariane' });
    expect(within(nav).queryByText('Secret account')).toBeNull();
    expect(within(nav).getByRole('link', { name: 'Accueil' })).toBeTruthy();
    expect(within(nav).getByRole('link', { name: 'Comptes' })).toBeTruthy();
    expect(within(nav).getByText('Chargement du compte').getAttribute('aria-busy')).toBe('true');
    rerender(
      view(
        '/portfolios/00000000-0000-7000-8000-000000000002',
        '/portfolios/00000000-0000-7000-8000-000000000002',
        null,
      ),
    );
    expect(within(nav).getByText('Compte').getAttribute('aria-current')).toBe('page');
    expect(within(nav).queryByText('Secret account')).toBeNull();
    expect(within(nav).queryByRole('status')).toBeNull();
  });
});

describe('breadcrumb and the active tab', () => {
  const renderAccount = () => {
    window.history.replaceState(null, '', ACCOUNT_PATH);
    const setPath = vi.fn();
    render(
      <AppShell path={ACCOUNT_PATH} setPath={setPath}>
        <AccountLabel path={ACCOUNT_PATH} label="Livret" />
        <AccountNavigation accountId={ACCOUNT_PATH.slice('/accounts/'.length)} tab="account" />
      </AppShell>,
    );
    return setPath;
  };

  it('follows a tab click without a path change and browser back', async () => {
    renderAccount();
    expect(trailOf()).toEqual(['Accueil', 'Comptes', 'Livret']);

    fireEvent.click(screen.getByRole('link', { name: 'Solde' }));

    expect(window.location.pathname).toBe(ACCOUNT_PATH);
    expect(trailOf()).toEqual(['Accueil', 'Comptes', 'Livret', 'Solde']);
    act(() => window.history.back());
    await waitFor(() => expect(trailOf()).toEqual(['Accueil', 'Comptes', 'Livret']));
    act(() => window.history.forward());
    await waitFor(() => expect(trailOf()).toEqual(['Accueil', 'Comptes', 'Livret', 'Solde']));
  });

  it('leads back to the default tab from the object segment', () => {
    renderAccount();
    fireEvent.click(screen.getByRole('link', { name: 'Solde' }));
    const nav = screen.getByRole('navigation', { name: 'Fil d’Ariane' });
    const object = within(nav).getByRole('link', { name: 'Livret' });
    expect(object.getAttribute('href')).toBe(ACCOUNT_PATH);

    fireEvent.click(object);

    expect(window.location.search).toBe('');
    expect(trailOf()).toEqual(['Accueil', 'Comptes', 'Livret']);
  });
});

describe('breadcrumb on a phone', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is not drawn: the back arrow beside the title replaces it', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query === '(max-width: 767px)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    render(
      <AppShell path="/budget/2026/03" setPath={vi.fn()}>
        <p>Content</p>
      </AppShell>,
    );
    expect(screen.queryByRole('navigation', { name: 'Fil d’Ariane' })).toBeNull();
  });
});
