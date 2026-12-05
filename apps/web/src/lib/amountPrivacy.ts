/**
 * Whether every amount is masked (UI-043). The choice is stored with the workspace; this module
 * holds what the screen shows now, and mirrors it in localStorage for the first paint only: the
 * value read from the server wins and rewrites the mirror.
 *
 * Caching contract: the formatters are pure functions that read `areAmountsHidden()` while
 * rendering, and a toggle renders the application again from `AuthenticatedApp` without
 * remounting it. This only holds while no component keeps formatted output across renders:
 * no `React.memo`, and any `useMemo`, `useCallback`, query `select` or state that holds
 * formatted amounts must include `useAmountPrivacy()` in its dependencies.
 */

/** Fixed length on purpose: the mask must not reveal the order of magnitude of an amount. */
export const AMOUNT_MASK = '••••••';

const MIRROR_KEY = 'cadran.amountsHidden.mirror';
/** The browser-only choice of earlier versions, `'1'` when hidden, until it is imported once. */
export const LEGACY_AMOUNTS_KEY = 'cadran.amountsHidden';

type Listener = () => void;

const listeners = new Set<Listener>();

function stored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

// Read at module load, before the first render. Only a mirror saying "shown" shows amounts: a
// device without one (or with blocked storage) stays masked until the preferences are read.
let hidden = stored(MIRROR_KEY) !== '0';

/** A choice the server does not hold yet: it prevails over what is read until the server agrees. */
let unconfirmed: boolean | null = stored(LEGACY_AMOUNTS_KEY) === '1' ? true : null;
if (unconfirmed) hidden = true;

export function areAmountsHidden(): boolean {
  return hidden;
}

function show(next: boolean): void {
  try {
    window.localStorage.setItem(MIRROR_KEY, next ? '1' : '0');
  } catch {
    // The choice still applies to this page view.
  }
  if (next === hidden) return;
  hidden = next;
  listeners.forEach((listener) => listener());
}

/** Shows the given value and forgets any unconfirmed choice. */
export function setAmountsHidden(next: boolean): void {
  unconfirmed = null;
  show(next);
}

/** A choice made on this page: applied at once, before it is saved. */
export function chooseAmountsHidden(next: boolean): void {
  try {
    // The new choice supersedes one still waiting to be imported.
    window.localStorage.removeItem(LEGACY_AMOUNTS_KEY);
  } catch {
    // Blocked storage holds no earlier choice either.
  }
  unconfirmed = next;
  show(next);
}

/**
 * The value read from the server wins, except over a choice it does not hold yet: while a save is
 * in flight, or after a mask that could not be saved, the older value never unmasks the screen.
 */
export function applyStoredAmountsHidden(value: boolean, saving: boolean): void {
  if (unconfirmed !== null && (saving || value !== unconfirmed)) return;
  setAmountsHidden(value);
}

export function subscribeAmountPrivacy(listener: Listener): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}
