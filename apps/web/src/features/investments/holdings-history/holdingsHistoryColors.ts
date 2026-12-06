import { ACCENT_COLOUR } from '@/lib/default-colours';
import type { HoldingsHistorySeries } from '@cadran/api-client';

/**
 * Share of the accent kept by each successive line, the rest being the plate. The last step is the
 * faintest that still keeps 3:1 against the plate of either theme with every accent.
 */
export const ACCENT_STEPS = [100, 88, 78, 70] as const;

/** The accent of the interface, then softer mixes of it in fixed steps: one hue, told apart by lightness. */
export function accentShade(index: number): string {
  const kept = ACCENT_STEPS[index % ACCENT_STEPS.length];
  return kept === 100
    ? ACCENT_COLOUR
    : `color-mix(in srgb, ${ACCENT_COLOUR} ${kept}%, var(--bg-surface-1))`;
}

/** The neutral of the accounts valued in total, which have no line of their own (drawn dashed). */
const UNSPLIT = 'var(--chart-allocation-2)';

/**
 * One colour per series, by key, whatever the groups or their colours: the accent of the interface
 * for the first account or instrument, softer steps of it for the next ones. The accounts valued in
 * total take a neutral.
 */
export function seriesColors(series: readonly HoldingsHistorySeries[]): Map<string, string> {
  const colors = new Map<string, string>();
  let index = 0;
  for (const line of series) {
    if (line.kind === 'UNSPLIT') {
      colors.set(line.key, UNSPLIT);
    } else {
      colors.set(line.key, accentShade(index));
      index += 1;
    }
  }
  return colors;
}
