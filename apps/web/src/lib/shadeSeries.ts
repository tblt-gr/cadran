import { isDefaultColour, softerShade } from '@/lib/default-colours';
import { canonicalSvgColor } from '@/lib/svg-color';

function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  if (max === min) return [0, 0, lightness];
  const delta = max - min;
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  const hue =
    max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return [(hue * 60 + 360) % 360, saturation, lightness];
}

function toHex(hue: number, saturation: number, lightness: number): string {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const offset = lightness - chroma / 2;
  const [r, g, b] =
    hue < 60
      ? [chroma, x, 0]
      : hue < 120
        ? [x, chroma, 0]
        : hue < 180
          ? [0, chroma, x]
          : hue < 240
            ? [0, x, chroma]
            : hue < 300
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return `#${[r, g, b]
    .map((channel) =>
      Math.round((channel + offset) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')
    .toUpperCase()}`;
}

/** A default token has no hex to shade: its members take softer mixes of it. */
function softerShades(token: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => softerShade(token, index, count));
}

/**
 * `count` shades of one colour, from lighter to darker, keeping its hue: the members of a group read
 * as parts of the group's colour. A colour that is not canonical hex is returned as it is.
 */
export function shadeSeries(color: string | null | undefined, count: number): (string | null)[] {
  if (isDefaultColour(color)) return softerShades(color, count);
  const base = canonicalSvgColor(color);
  if (base === null || count <= 1)
    return Array.from({ length: count }, () => base ?? color ?? null);
  const [hue, saturation, lightness] = toHsl(base);
  // Centred on the group colour, with a bounded spread so every slice stays readable on the dark field.
  const spread = Math.min(0.36, 0.09 * (count - 1));
  return Array.from({ length: count }, (_, index) => {
    const shifted = lightness + spread / 2 - (spread * index) / (count - 1);
    return toHex(hue, saturation, Math.min(0.8, Math.max(0.28, shifted)));
  });
}

type PlateTheme = 'dark' | 'light';

/**
 * The plate a line sits on when the real `--bg-surface-1` cannot be read: near-black or white,
 * built from a lightness so no colour literal lives here.
 */
function fallbackPlate(theme: PlateTheme): string {
  return toHex(0, 0, theme === 'dark' ? 0.07 : 1);
}

/** WCAG 2.2 minimum for a graphical object. */
const LINE_CONTRAST = 3.05;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two canonical hex colours. */
export function contrastRatio(first: string, second: string): number {
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [
    number,
    number,
  ];
  return (high + 0.05) / (low + 0.05);
}

/**
 * Shades of a group colour for lines drawn on the plate of a theme. Same hue and saturation, a
 * bounded lightness band of the theme, and every shade pushed away from the plate until it keeps
 * 3:1 against it, so a dark group colour never sinks into the dark plate nor a pale one into the light.
 */
export function shadeLines(
  color: string | null | undefined,
  count: number,
  theme: PlateTheme,
  /** Canonical hex of the plate (`--bg-surface-1`); a stand-in of the theme when unknown. */
  plateColor?: string | null,
): (string | null)[] {
  if (isDefaultColour(color)) return softerShades(color, count);
  const base = canonicalSvgColor(color);
  if (base === null) return Array.from({ length: count }, () => color ?? null);
  const [hue, saturation, lightness] = toHsl(base);
  const [low, high] = theme === 'dark' ? [0.5, 0.78] : [0.26, 0.5];
  const spread = count <= 1 ? 0 : Math.min(0.24, 0.08 * (count - 1));
  const center = Math.min(high - spread / 2, Math.max(low + spread / 2, lightness));
  const plate = canonicalSvgColor(plateColor) ?? fallbackPlate(theme);
  return Array.from({ length: count }, (_, index) => {
    let level = count <= 1 ? lightness : center + spread / 2 - (spread * index) / (count - 1);
    let hex = toHex(hue, saturation, level);
    const step = theme === 'dark' ? 0.01 : -0.01;
    while (contrastRatio(hex, plate) < LINE_CONTRAST && level > 0 && level < 1) {
      level += step;
      hex = toHex(hue, saturation, level);
    }
    return count <= 1 && hex === toHex(hue, saturation, lightness) ? base : hex;
  });
}
