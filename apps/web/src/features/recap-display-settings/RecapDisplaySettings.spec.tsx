import type { MonthlyRecapPreferences } from '@cadran/api-client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { RecapDisplaySettings } from './RecapDisplaySettings';

const api = vi.hoisted(() => ({
  getSession: vi.fn(),
  readMonthlyRecapPreferences: vi.fn(),
  saveMonthlyRecapPreferences: vi.fn(),
  listCategories: vi.fn(),
}));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } });
const failure = (status: number) => ({ error: { status }, response: { ok: false, status } });

let stored: MonthlyRecapPreferences;

function renderSettings() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RecapDisplaySettings />
    </QueryClientProvider>,
  );
}

const editButton = () =>
  screen.getByRole<HTMLButtonElement>('button', { name: 'Modifier l’affichage' });
async function openModal() {
  await waitFor(() => expect(editButton().disabled).toBe(false));
  fireEvent.click(editButton());
  const dialog = screen.getByRole('dialog', { name: 'Affichage de la synthèse' });
  await within(dialog).findByLabelText('Courses');
  return dialog;
}

beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  stored = { visibleAxes: ['FIXED', 'VARIABLE'], visibleCategoryIds: [], version: 2 };
  api.getSession.mockResolvedValue(ok({ workspace: { role: 'OWNER' } }));
  api.readMonthlyRecapPreferences.mockImplementation(async () => ok(stored));
  api.saveMonthlyRecapPreferences.mockImplementation(async ({ body }) => {
    stored = { ...body, version: stored.version + 1 };
    return ok(stored);
  });
  api.listCategories.mockResolvedValue(
    ok({ items: [{ id: 'food', label: 'Courses', parentId: null, archivedAt: null }], total: 1 }),
  );
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('RecapDisplaySettings', () => {
  it('keeps the real button, disabled, with the summary as a block while loading', () => {
    api.readMonthlyRecapPreferences.mockReturnValue(new Promise(() => undefined));
    renderSettings();

    expect(editButton().disabled).toBe(true);
    expect(document.querySelector('p [data-skeleton]')).toBeTruthy();
  });

  it('summarizes the choice and saves it through the shared modal', async () => {
    renderSettings();
    expect(await screen.findByText('2 axes, 0 catégorie affichés')).toBeTruthy();

    const dialog = await openModal();
    fireEvent.click(within(dialog).getByLabelText('Courses'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    expect(await screen.findByText('2 axes, 1 catégorie affichés')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.saveMonthlyRecapPreferences).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { visibleAxes: ['FIXED', 'VARIABLE'], visibleCategoryIds: ['food'], version: 2 },
      }),
    );
  });

  it('explains a stale version and reloads the current value on demand', async () => {
    renderSettings();
    const dialog = await openModal();
    api.saveMonthlyRecapPreferences.mockImplementationOnce(async () => {
      stored = { visibleAxes: ['FIXED'], visibleCategoryIds: ['food'], version: 7 };
      return failure(409);
    });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Les préférences ont changé dans un autre onglet.',
    );
    expect(await screen.findByText('1 axe, 1 catégorie affichés')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Recharger les préférences' }));

    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    const reloaded = screen.getByRole('dialog');
    expect((await within(reloaded).findByLabelText<HTMLInputElement>('Courses')).checked).toBe(
      true,
    );
  });

  it('shows a failed save and keeps the previous value', async () => {
    renderSettings();
    const dialog = await openModal();
    api.saveMonthlyRecapPreferences.mockResolvedValueOnce(failure(500));

    fireEvent.click(within(dialog).getByLabelText('Courses'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer' }));

    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(screen.getByText('2 axes, 0 catégorie affichés')).toBeTruthy();
  });

  it('offers a retry when the preferences cannot be read', async () => {
    api.readMonthlyRecapPreferences.mockResolvedValueOnce(failure(500));
    renderSettings();

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Les préférences d’affichage sont indisponibles.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));

    expect(await screen.findByText('2 axes, 0 catégorie affichés')).toBeTruthy();
  });

  it('shows the summary alone to anyone but the owner', async () => {
    api.getSession.mockResolvedValue(ok({ workspace: { role: 'VIEWER' } }));
    renderSettings();

    await screen.findByText('2 axes, 0 catégorie affichés');
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
  });
});
