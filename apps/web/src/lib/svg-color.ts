import { canonicalHex, displayColour } from '@/lib/default-colours';

/** Only canonical hex data may reach a group SVG fill or stroke: also the input boundary. */
export function canonicalSvgColor(value: string | null | undefined): string | null {
  return canonicalHex(value);
}

/** A colour about to be drawn: hex data or a default token, else the neutral. */
export function svgColor(value: string | null | undefined): string {
  return displayColour(value) ?? 'var(--text-muted)';
}
