import { useSyncExternalStore } from 'react';

function subscribe(notify: () => void) {
  window.addEventListener('popstate', notify);
  return () => window.removeEventListener('popstate', notify);
}

/** The query string, followed across tab clicks and browser back and forward. */
export function useLocationSearch() {
  return useSyncExternalStore(subscribe, () => window.location.search);
}
