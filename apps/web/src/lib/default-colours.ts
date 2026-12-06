/**
 * The one place that decides the colour of something the owner gave no colour to. The colours are
 * CSS tokens, never stored values: a change of accent or theme repaints every default at once.
 */

/** The main colour of the interface (white platinum on the night theme, dark neutral on the light one). */
export const ACCENT_COLOUR = 'var(--accent)';

/** Further series tokens: muted hues declared per theme and per accent, none close to the accent. */
const SERIES_COUNT = 8;

/** How far the last of several shades moves from its colour towards the plate, at most. */
const SHADE_SPREAD = 0.3;

/** A token a default can take: the accent, a series hue, or a softer mix of one of them. */
const DEFAULT_TOKEN =
  /^(?:var\(--(?:accent|chart-series-[1-8])\)|color-mix\(in srgb, var\(--(?:accent|chart-series-[1-8])\) \d{1,3}%, var\(--bg-surface-1\)\))$/;

export function isDefaultColour(value: string | null | undefined): value is string {
  return typeof value === 'string' && DEFAULT_TOKEN.test(value);
}

/** Slot 0 (the first or only series) is the accent; the next ones take the series hues in turn. */
export function seriesColour(slot: number): string {
  return slot <= 0 ? ACCENT_COLOUR : `var(--chart-series-${((slot - 1) % SERIES_COUNT) + 1})`;
}

/** The colour the owner chose, as canonical hex, else the default of the slot. */
export function colourOrDefault(chosen: string | null | undefined, slot = 0): string {
  return canonicalHex(chosen) ?? seriesColour(slot);
}

export function canonicalHex(value: string | null | undefined): string | null {
  return value?.length === 7 && /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : null;
}

/** The colour itself, then softer mixes of it: one hue, told apart by lightness. */
export function softerShade(colour: string, index: number, count: number): string {
  if (index === 0 || count <= 1) return colour;
  const mixed = Math.round(Math.min(SHADE_SPREAD, 0.1 * (count - 1)) * (index / (count - 1)) * 100);
  return `color-mix(in srgb, ${colour} ${100 - mixed}%, var(--bg-surface-1))`;
}

/** What may be drawn: canonical hex data or a default token, never any other string. */
export function displayColour(value: string | null | undefined): string | null {
  return canonicalHex(value) ?? (isDefaultColour(value) ? value : null);
}

/** Chosen colours kept, every other entry taking the next default slot so that slices stay distinct. */
export function fillSlots(chosen: readonly (string | null | undefined)[]): string[] {
  let slot = 0;
  return chosen.map((colour) => canonicalHex(colour) ?? seriesColour(slot++));
}
