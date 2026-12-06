import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { EmergencyFundPolicyModal } from './EmergencyFundPolicyModal';
import { coverageShortfall, defaultPolicy } from './fixtures';

const api = vi.hoisted(() => ({
  readEmergencyFundCoverage: vi.fn(),
  readEmergencyFundPolicy: vi.fn(),
  updateEmergencyFundPolicy: vi.fn(),
  listCategories: vi.fn(),
  getSession: vi.fn(),
  listAccounts: vi.fn(),
  listAccountGroups: vi.fn(),
}));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));
const respond = <T,>(data: T, status = 200) =>
  Promise.resolve({
    data: status < 400 ? data : undefined,
    error: status < 400 ? undefined : data,
    response: new Response(JSON.stringify(data), { status }),
  });

const account = (id: string, label: string, includeInNetWorth = true) => ({
  id,
  label,
  includeInNetWorth,
  liquidityLevel: 'IMMEDIATE',
  primaryGroupId: 'g1',
});

function renderModal(close = vi.fn()) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <EmergencyFundPolicyModal close={close} />
    </QueryClientProvider>,
  );
  return close;
}

describe('EmergencyFundPolicyModal', () => {
  beforeEach(() => {
    api.listAccounts.mockImplementation(() =>
      respond({ items: [account('a1', 'Livret A'), account('a2', 'Compte pro', false)], total: 2 }),
    );
    api.listAccountGroups.mockImplementation(() => respond({ items: [], total: 0 }));
    api.readEmergencyFundPolicy.mockImplementation(() => respond(defaultPolicy));
    api.readEmergencyFundCoverage.mockImplementation(() => respond(coverageShortfall));
    api.listCategories.mockImplementation(() => respond({ items: [], total: 0 }));
    api.getSession.mockImplementation(() => respond({ workspace: { baseCurrency: 'EUR' } }));
    api.updateEmergencyFundPolicy.mockImplementation(() => respond(defaultPolicy));
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('keeps policy fields and save visible but disabled while loading', () => {
    api.readEmergencyFundPolicy.mockImplementation(() => new Promise(() => {}));
    renderModal();
    expect(screen.getByText('Paramétrage')).toBeTruthy();
    const skeleton = screen.getByTestId('emergency-policy-skeleton');
    const save = within(skeleton).getByRole('button', {
      name: 'Enregistrer',
    }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(save.closest('fieldset')).toBeNull();
    expect(skeleton.querySelector('[data-skeleton]')).toBeTruthy();
    expect(skeleton.querySelector('input:checked')).toBeNull();
    expect((skeleton.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
  });

  it('saves the default policy at version 0 and closes', async () => {
    const close = renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    await screen.findByLabelText(/objectif en mois/i);
    fireEvent.change(screen.getByLabelText(/objectif en mois/i), { target: { value: '4,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(api.updateEmergencyFundPolicy.mock.calls[0][0].body).toEqual({
      essentialMode: 'AXIS',
      essentialCategoryIds: [],
      referenceMode: 'PREVIOUS_YEAR',
      trailingMonths: null,
      targetMonths: '4.5',
      version: 0,
      targetMode: 'MONTHS',
      targetAmount: null,
      targetRatio: null,
    });
  });

  it('saves a fixed amount in the workspace currency', async () => {
    const close = renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    await screen.findByLabelText(/objectif en mois/i);
    fireEvent.click(screen.getByRole('radio', { name: 'Montant fixe' }));
    expect(screen.queryByLabelText(/objectif en mois/i)).toBeNull();
    fireEvent.change(screen.getByLabelText('Montant visé'), { target: { value: '15000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(api.updateEmergencyFundPolicy.mock.calls[0][0].body).toMatchObject({
      targetMode: 'AMOUNT',
      targetAmount: { value: '15000', assetCode: 'EUR' },
      targetRatio: null,
    });
  });

  it('saves a share of the annual income as an exact ratio', async () => {
    const close = renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    await screen.findByLabelText(/objectif en mois/i);
    fireEvent.click(screen.getByRole('radio', { name: 'Part du revenu annuel' }));
    fireEvent.change(screen.getByLabelText(/Part du revenu annuel \(en %\)/), {
      target: { value: '50' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(api.updateEmergencyFundPolicy.mock.calls[0][0].body).toMatchObject({
      targetMode: 'INCOME_RATIO',
      targetAmount: null,
      targetRatio: '0.50',
    });
  });

  it('refuses an empty fixed amount without calling the API', async () => {
    renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    await screen.findByLabelText(/objectif en mois/i);
    fireEvent.click(screen.getByRole('radio', { name: 'Montant fixe' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(/montant strictement positif/)).toBeTruthy();
    expect(api.updateEmergencyFundPolicy).not.toHaveBeenCalled();
  });

  it('refuses an out-of-range target without calling the API', async () => {
    renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    fireEvent.change(await screen.findByLabelText(/objectif en mois/i), {
      target: { value: '60.5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(/de 0 à 60/)).toBeTruthy();
    expect(api.updateEmergencyFundPolicy).not.toHaveBeenCalled();
  });

  it('bounds the trailing months from 1 to 24', async () => {
    renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    await screen.findByLabelText(/objectif en mois/i);
    fireEvent.click(screen.getByRole('radio', { name: /derniers mois complets/i }));
    fireEvent.change(screen.getByLabelText(/nombre de mois/i), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(/entier de 1 à 24/)).toBeTruthy();
    expect(api.updateEmergencyFundPolicy).not.toHaveBeenCalled();
  });

  it('requires a category in categories mode', async () => {
    renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    await screen.findByLabelText(/objectif en mois/i);
    fireEvent.click(screen.getByRole('radio', { name: /catégories choisies/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(/de 1 à 50 catégories/)).toBeTruthy();
    expect(api.updateEmergencyFundPolicy).not.toHaveBeenCalled();
  });

  it('lists the saved categories and lets one be removed', async () => {
    api.readEmergencyFundPolicy.mockImplementation(() =>
      respond({
        ...defaultPolicy,
        essentialMode: 'CATEGORIES',
        essentialCategories: [{ id: 'c1', label: 'Loyer', archived: false }],
        version: 2,
      }),
    );
    api.listCategories.mockImplementation(() =>
      respond({
        items: [
          { id: 'c1', label: 'Loyer', parentId: null, sortOrder: 1, archivedAt: '2026-01-01' },
        ],
        total: 1,
      }),
    );
    renderModal();
    const box = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Loyer' });
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    expect(screen.queryByRole('checkbox', { name: 'Loyer', checked: true })).toBeNull();
  });

  it('says the policy changed elsewhere on a 409 and keeps the modal open', async () => {
    api.updateEmergencyFundPolicy.mockImplementation(() =>
      respond({ code: 'version_conflict' }, 409),
    );
    const close = renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    await screen.findByLabelText(/objectif en mois/i);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(/modifiée ailleurs/)).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
  });

  it('keeps the draft on a 409 and resends it with the reloaded version', async () => {
    api.updateEmergencyFundPolicy.mockImplementationOnce(() =>
      respond({ code: 'version_conflict' }, 409),
    );
    const close = renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    const target = await screen.findByLabelText(/objectif en mois/i);
    fireEvent.change(target, { target: { value: '8' } });
    api.readEmergencyFundPolicy.mockImplementation(() => respond({ ...defaultPolicy, version: 4 }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await screen.findByText(/modifiée ailleurs/);
    expect((screen.getByLabelText(/objectif en mois/i) as HTMLInputElement).value).toBe('8');
    await waitFor(() => expect(api.readEmergencyFundPolicy).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(api.updateEmergencyFundPolicy.mock.calls[1][0].body).toMatchObject({
      targetMonths: '8',
      version: 4,
    });
  });

  it('names the ineligible category on invalid_emergency_fund_category', async () => {
    api.updateEmergencyFundPolicy.mockImplementation(() =>
      respond({ code: 'invalid_emergency_fund_category' }, 422),
    );
    renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    await screen.findByLabelText(/objectif en mois/i);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(/n’est pas éligible/)).toBeTruthy();
  });

  it('offers active budget-included expense categories as a tree and saves the choice', async () => {
    const category = (
      id: string,
      label: string,
      budgetIncluded: boolean,
      parentId: string | null = null,
    ) => ({
      id,
      label,
      type: 'EXPENSE',
      budgetIncluded,
      archivedAt: null,
      parentId,
      sortOrder: 1,
      effectiveColor: null,
      effectiveIcon: null,
    });
    api.listCategories.mockImplementation(() =>
      respond({
        items: [
          category('k1', 'Courses', true, 'k3'),
          category('k2', 'Hors budget', false),
          category('k3', 'Maison', false),
        ],
        page: 1,
        pageSize: 100,
        total: 3,
      }),
    );
    const close = renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    await screen.findByLabelText(/objectif en mois/i);
    fireEvent.click(screen.getByRole('radio', { name: /catégories choisies/i }));
    const child = await screen.findByRole('checkbox', { name: 'Maison › Courses' });
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Maison' }).disabled).toBe(true);
    expect(screen.queryByRole('checkbox', { name: 'Hors budget' })).toBeNull();
    fireEvent.click(child);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(api.updateEmergencyFundPolicy.mock.calls[0][0].body).toMatchObject({
      essentialMode: 'CATEGORIES',
      essentialCategoryIds: ['k1'],
    });
  });

  it('shows a generic refusal on a 422', async () => {
    api.updateEmergencyFundPolicy.mockImplementation(() => respond({ code: 'invalid' }, 422));
    renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    await screen.findByLabelText(/objectif en mois/i);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(/politique est refusée/)).toBeTruthy();
  });

  it('shows an error when the policy cannot be loaded', async () => {
    api.readEmergencyFundPolicy.mockImplementation(() => respond({}, 500));
    renderModal();
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('explains a workspace too large to compute when the policy read is refused', async () => {
    api.readEmergencyFundPolicy.mockImplementation(() =>
      respond({ code: 'emergency_fund_scope_too_large' }, 422),
    );
    renderModal();
    expect(await screen.findByText(/trop de comptes ou de catégories/)).toBeTruthy();
  });
  it('sends the chosen accounts only once the selection differs', async () => {
    const close = renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    fireEvent.click(await screen.findByRole('tab', { name: /^Comptes/ }));
    const box = (await screen.findByRole('checkbox', { name: /Livret A/ })) as HTMLInputElement;
    const excluded = screen.getByRole('checkbox', { name: /Compte pro/ }) as HTMLInputElement;
    expect(excluded.disabled).toBe(true);
    expect(screen.getByText(/exclu du patrimoine net/)).toBeTruthy();
    fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(api.updateEmergencyFundPolicy.mock.calls[0][0].body.accountIds).toEqual(['a1']);
  });

  it('groups the accounts and leaves an untouched or restored selection out of the save', async () => {
    api.listAccountGroups.mockImplementation(() =>
      respond({
        items: [{ id: 'g1', label: 'Épargne', parentId: null, sortOrder: 0 }],
        total: 1,
      }),
    );
    const close = renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    fireEvent.click(await screen.findByRole('tab', { name: /^Comptes/ }));
    const group = await screen.findByRole('group', { name: 'Épargne' });
    const box = within(group).getByRole('checkbox', { name: /Livret A/ });
    fireEvent.click(box);
    fireEvent.click(box);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(api.updateEmergencyFundPolicy.mock.calls[0][0].body).not.toHaveProperty('accountIds');
  });

  it('shows two tabs, the number of selected accounts and keeps changes across a switch', async () => {
    api.readEmergencyFundPolicy.mockImplementation(() =>
      respond({ ...defaultPolicy, accountIds: ['a1'] }),
    );
    const close = renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    const settings = await screen.findByRole('tab', { name: 'Paramètres' });
    const accounts = screen.getByRole('tab', { name: 'Comptes 1' });
    expect(settings.getAttribute('aria-selected')).toBe('true');
    fireEvent.change(await screen.findByLabelText(/objectif en mois/i), {
      target: { value: '9' },
    });
    fireEvent.keyDown(settings, { key: 'ArrowRight' });
    expect(accounts.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('checkbox', { name: /Livret A/ }));
    expect(screen.getByRole('tab', { name: 'Comptes 0' })).toBeTruthy();
    fireEvent.click(settings);
    expect((screen.getByLabelText(/objectif en mois/i) as HTMLInputElement).value).toBe('9');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(close).toHaveBeenCalled());
    expect(api.updateEmergencyFundPolicy).toHaveBeenCalledTimes(1);
    expect(api.updateEmergencyFundPolicy.mock.calls[0][0].body).toMatchObject({
      targetMonths: '9',
      accountIds: [],
    });
  });

  it('marks and focuses the settings tab when a refused save hides the error', async () => {
    const close = renderModal();
    await waitFor(() => expect(screen.queryByTestId('emergency-policy-skeleton')).toBeNull());
    fireEvent.click(await screen.findByRole('tab', { name: /^Comptes/ }));
    fireEvent.click(screen.getByRole('radio', { name: 'Montant fixe', hidden: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    const settings = await screen.findByRole('tab', { name: /^Paramètres.*Erreur à corriger/ });
    expect(settings.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(settings);
    expect(api.updateEmergencyFundPolicy).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });

  it('marks the accounts tab when the server refuses an account', async () => {
    api.updateEmergencyFundPolicy.mockImplementation(() =>
      respond({ code: 'invalid_emergency_fund_account' }, 422),
    );
    renderModal();
    await screen.findByLabelText(/objectif en mois/i);
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    const accounts = await screen.findByRole('tab', { name: /^Comptes.*Erreur à corriger/ });
    expect(accounts.getAttribute('aria-selected')).toBe('true');
  });
});
