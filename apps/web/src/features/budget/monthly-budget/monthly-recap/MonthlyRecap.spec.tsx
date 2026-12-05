import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { MonthlyRecap } from './MonthlyRecap';

const api = vi.hoisted(() => ({
  listCategories: vi.fn(),
  readMonthlyRecapPreferences: vi.fn(),
  saveMonthlyRecapPreferences: vi.fn(),
}));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));
vi.mock('@/features/auth/useSession', () => ({
  useSession: () => ({ data: { workspace: { role: 'OWNER' } } }),
}));
vi.mock('./useMonthlyRecap', async (original) => ({
  ...(await original<typeof import('./useMonthlyRecap')>()),
  useMonthlyRecap: () => ({
    data: { state: 'READY', totals: { categories: [{ id: 'rent' }, { id: 'food' }] } },
    isPending: false,
    isError: false,
  }),
}));
vi.mock('./totals-card/TotalsCard', () => ({
  TotalsCard: ({ onConfigure }: { onConfigure: () => void }) => (
    <button onClick={onConfigure} type="button">
      configure
    </button>
  ),
}));
vi.mock('./wealth-card/WealthCard', () => ({ WealthCard: () => null }));
vi.mock('./account-recap/AccountRecap', () => ({ AccountRecap: () => null }));

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } });
const preferences = { visibleCategoryIds: ['rent'], visibleAxes: [], version: 4 };
const box = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const saveButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Enregistrer' });

beforeEach(() => {
  api.listCategories.mockResolvedValue(
    ok({
      items: [
        { id: 'rent', label: 'Loyer' },
        { id: 'food', label: 'Courses' },
      ],
      total: 2,
    }),
  );
  api.readMonthlyRecapPreferences.mockResolvedValue(ok(preferences));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MonthlyRecap preferences conflict', () => {
  it('keeps the alert and the draft after a 409 until reload', async () => {
    const newer = { visibleCategoryIds: [], visibleAxes: [], version: 5 };
    api.saveMonthlyRecapPreferences.mockImplementationOnce(() => {
      api.readMonthlyRecapPreferences.mockResolvedValue(ok(newer));
      return Promise.resolve({ response: { ok: false, status: 409 } });
    });
    api.saveMonthlyRecapPreferences.mockResolvedValue(ok({ ...newer, version: 6 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MonthlyRecap month="2026-11" />
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'configure' }));
    fireEvent.click(await screen.findByLabelText('Courses'));
    fireEvent.click(saveButton());
    await waitFor(() => expect(client.getQueryData(['monthly-recap-preferences'])).toEqual(newer));
    await waitFor(() => expect(client.isFetching()).toBe(0));

    const reload = screen.getByRole('button', { name: /Recharger/ });
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(box('Loyer').checked).toBe(true);
    expect(box('Courses').checked).toBe(true);
    expect(saveButton().disabled).toBe(true);

    fireEvent.click(reload);
    await waitFor(() => expect(box('Loyer').checked).toBe(false));
    expect(box('Courses').checked).toBe(false);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(saveButton());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.saveMonthlyRecapPreferences.mock.calls[1]![0].body.version).toBe(5);
  });
});
