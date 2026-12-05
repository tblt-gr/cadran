import {
  saveAnnualReportPreferences,
  readAnnualReportPreferences,
  type InterfacePreferences,
} from '@cadran/api-client';
import type { QueryClient } from '@tanstack/react-query';
import { withCsrfRetry } from '@/features/auth/withCsrfRetry';
import {
  columnsPatch,
  PERFORMANCE_COLUMN_IDS,
  shownColumns,
} from '@/features/portfolio/performance/performance-tab/performance-columns/performanceColumnChoice';
import { workspaceAccountsQueryOptions } from '@/features/portfolio/performance/performance-tab/performance-columns/useWorkspaceAccounts';
import { annualRequestError } from '@/features/reports/annual/useAnnualReport';
import {
  interfacePreferencesQueryOptions,
  updateInterfacePreferences,
} from '@/features/settings/interface/useInterfacePreferences';
import { unwrap } from '@/lib/apiRequest';
import {
  CHANGES_KEY,
  columnKeys,
  COLUMNS_KEY_PREFIX,
  EMPTY_TRANSFERS_KEY,
  LEGACY_AMOUNTS_KEY,
} from './localChoices';

function localColumns(key: string): readonly string[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null');
    return shownColumns(Array.isArray(stored) ? stored.map(String) : []);
  } catch {
    return PERFORMANCE_COLUMN_IDS;
  }
}

/**
 * What the local values change in the document: only a choice the server still has at its default.
 * Read from storage at each call, so a choice made meanwhile is not overwritten by a retry.
 */
function interfaceChanges(
  current: InterfacePreferences,
  accountIds: readonly string[] | undefined,
): Partial<InterfacePreferences> {
  const changes: Partial<InterfacePreferences> = {};
  if (window.localStorage.getItem(LEGACY_AMOUNTS_KEY) === '1' && !current.amountsHidden) {
    changes.amountsHidden = true;
  }
  if (
    window.localStorage.getItem(EMPTY_TRANSFERS_KEY) === '1' &&
    !current.showEmptyTransferAccounts
  ) {
    changes.showEmptyTransferAccounts = true;
  }

  let document = current.performanceColumns;
  for (const key of columnKeys()) {
    const accountId = key.slice(COLUMNS_KEY_PREFIX.length);
    const columns = localColumns(key);
    if (
      accountIds?.includes(accountId) &&
      current.performanceColumns[accountId] === undefined &&
      columns.length < PERFORMANCE_COLUMN_IDS.length
    ) {
      document = columnsPatch(
        accountId,
        columns,
        accountIds,
      )({
        performanceColumns: document,
      }).performanceColumns;
      changes.performanceColumns = document;
    }
  }

  return changes;
}

async function importInterfaceChoices(client: QueryClient): Promise<void> {
  const keys = [LEGACY_AMOUNTS_KEY, EMPTY_TRANSFERS_KEY, ...columnKeys()].filter(
    (key) => window.localStorage.getItem(key) !== null,
  );
  if (keys.length === 0) return;
  // The list also says which accounts still exist; without it nothing is imported or removed.
  const accountIds = columnKeys().length
    ? (await client.fetchQuery(workspaceAccountsQueryOptions)).map((account) => account.id)
    : undefined;
  const current = await client.fetchQuery(interfacePreferencesQueryOptions);
  if (Object.keys(interfaceChanges(current, accountIds)).length > 0) {
    await updateInterfacePreferences(client, (latest) => interfaceChanges(latest, accountIds));
  }
  keys.forEach((key) => window.localStorage.removeItem(key));
}

async function importReportChanges(client: QueryClient): Promise<void> {
  const local = window.localStorage.getItem(CHANGES_KEY);
  if (local === null) return;
  if (local === '1') {
    const current = unwrap(await readAnnualReportPreferences({}), annualRequestError);
    if (!current.showChanges) {
      const result = await withCsrfRetry(() =>
        saveAnnualReportPreferences({ body: { ...current, showChanges: true } }),
      );
      client.setQueryData(['annual-report-preferences'], unwrap(result, annualRequestError));
    }
  }
  window.localStorage.removeItem(CHANGES_KEY);
}

/**
 * Sends the browser-only choices of earlier versions once, then removes their keys. A refused or
 * failed write keeps the key, so the next load tries again.
 */
export async function importLocalChoices(client: QueryClient): Promise<void> {
  await Promise.allSettled([importInterfaceChoices(client), importReportChanges(client)]);
}
