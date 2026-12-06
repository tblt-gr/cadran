import { useMemo, useSyncExternalStore } from 'react';
import { canonicalSvgColor } from '@/lib/svg-color';

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'], attributes: true });
  return () => observer.disconnect();
}

function snapshot(): 'dark' | 'light' {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

/**
 * The theme painted on `<html>` (the system choice is already resolved there), live, with the hex of
 * the plate charts sit on (`--bg-surface-1`) so a colour can be checked against it. Null when unreadable.
 */
export function useChartPlate(): { plate: string | null; theme: 'dark' | 'light' } {
  const theme = useSyncExternalStore(subscribe, snapshot, () => 'dark' as const);
  // The tokens change with the theme attribute, which is why the theme keys the read.
  const plate = useMemo(
    () =>
      canonicalSvgColor(
        getComputedStyle(document.documentElement).getPropertyValue('--bg-surface-1').trim(),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [theme],
  );
  return { plate, theme };
}
