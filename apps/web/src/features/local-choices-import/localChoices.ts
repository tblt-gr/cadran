import { LEGACY_AMOUNTS_KEY } from '@/lib/amountPrivacy';

/** Where earlier versions kept the four display choices that now follow the workspace. */
export const EMPTY_TRANSFERS_KEY = 'cadran.budget.showEmptyTransferAccounts';
export const CHANGES_KEY = 'cadran.report.multiYear.changes';
export const COLUMNS_KEY_PREFIX = 'cadran:performance-columns:v1:';

export { LEGACY_AMOUNTS_KEY };

export function columnKeys(): string[] {
  return Object.keys(window.localStorage).filter((key) => key.startsWith(COLUMNS_KEY_PREFIX));
}

export function hasLocalChoices(): boolean {
  try {
    return (
      [LEGACY_AMOUNTS_KEY, EMPTY_TRANSFERS_KEY, CHANGES_KEY].some(
        (key) => window.localStorage.getItem(key) !== null,
      ) || columnKeys().length > 0
    );
  } catch {
    // Blocked storage holds nothing to import.
    return false;
  }
}
