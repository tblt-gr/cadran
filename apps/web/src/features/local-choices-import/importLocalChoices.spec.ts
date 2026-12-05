import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { importLocalChoices } from './importLocalChoices';
import { hasLocalChoices } from './localChoices';

const api = vi.hoisted(() => ({
  listAccounts: vi.fn(),
  readAnnualReportPreferences: vi.fn(),
  readInterfacePreferences: vi.fn(),
  saveAnnualReportPreferences: vi.fn(),
  saveInterfacePreferences: vi.fn(),
}));
vi.mock('@cadran/api-client', async (original) => ({
  ...(await original<typeof import('@cadran/api-client')>()),
  ...api,
}));

const ACCOUNT = '00000000-0000-7000-8000-0000000000a1';
const interfaceDefaults = {
  includeUpcoming: true,
  dashboardPins: [],
  amountsHidden: false,
  showEmptyTransferAccounts: false,
  showEmergencyFund: true,
  theme: 'dark',
  accent: 'platine',
  language: 'fr',
  performanceColumns: {},
  version: 2,
};
const report = {
  columns: ['cashIncome'],
  incompleteMonths: 'include',
  goalMarks: true,
  showChanges: false,
  version: 3,
};
const answer = (data: unknown, status = 200) =>
  Promise.resolve({
    ...(status === 200 ? { data } : { error: { status } }),
    response: new Response('{}', { status }),
  });
const run = () => importLocalChoices(new QueryClient());

beforeEach(() => {
  api.readInterfacePreferences.mockImplementation(() => answer(interfaceDefaults));
  api.readAnnualReportPreferences.mockImplementation(() => answer(report));
  api.saveInterfacePreferences.mockImplementation(({ body }) => answer(body));
  api.saveAnnualReportPreferences.mockImplementation(({ body }) => answer(body));
  api.listAccounts.mockImplementation(() => answer({ items: [{ id: ACCOUNT }], total: 1 }));
  window.localStorage.setItem('cadran.amountsHidden', '1');
  window.localStorage.setItem('cadran.budget.showEmptyTransferAccounts', '1');
  window.localStorage.setItem('cadran.report.multiYear.changes', '1');
  window.localStorage.setItem(`cadran:performance-columns:v1:${ACCOUNT}`, '["taxes","gone"]');
  window.localStorage.setItem('cadran:performance-columns:v1:deleted', '["gain"]');
});
afterEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe('importLocalChoices', () => {
  it('sends the four choices once, removes the keys and does nothing the second time', async () => {
    await run();

    expect(api.saveInterfacePreferences).toHaveBeenCalledTimes(1);
    expect(api.saveInterfacePreferences.mock.calls[0]?.[0].body).toEqual({
      ...interfaceDefaults,
      amountsHidden: true,
      showEmptyTransferAccounts: true,
      performanceColumns: { [ACCOUNT]: ['taxes'] },
    });
    expect(api.saveAnnualReportPreferences.mock.calls[0]?.[0].body).toEqual({
      ...report,
      showChanges: true,
    });
    expect(hasLocalChoices()).toBe(false);

    await run();
    expect(api.saveInterfacePreferences).toHaveBeenCalledTimes(1);
    expect(api.saveAnnualReportPreferences).toHaveBeenCalledTimes(1);
  });

  it('never overrides a choice the server no longer has at its default', async () => {
    api.readInterfacePreferences.mockImplementation(() =>
      answer({
        ...interfaceDefaults,
        amountsHidden: true,
        showEmptyTransferAccounts: true,
        performanceColumns: { [ACCOUNT]: ['gain'] },
      }),
    );
    api.readAnnualReportPreferences.mockImplementation(() =>
      answer({ ...report, showChanges: true }),
    );

    await run();

    expect(api.saveInterfacePreferences).not.toHaveBeenCalled();
    expect(api.saveAnnualReportPreferences).not.toHaveBeenCalled();
    expect(hasLocalChoices()).toBe(false);
  });

  it('keeps the keys of a write that failed', async () => {
    api.saveInterfacePreferences.mockImplementation(() => answer(null, 500));
    api.saveAnnualReportPreferences.mockImplementation(() => answer(null, 500));

    await run();

    expect(window.localStorage.getItem('cadran.amountsHidden')).toBe('1');
    expect(window.localStorage.getItem('cadran.report.multiYear.changes')).toBe('1');
  });
});
