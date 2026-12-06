import { useMemo, useSyncExternalStore } from 'react';

/** WCAG 2.2 minimum for a graphical object against its background. */
export const MIN_CONTRAST = 3;

/** What the diagram is painted over, and the colour it is blended with when a colour is too faint. */
export interface FlowPlate {
  /** The plate behind the diagram, as `#rrggbb`. */
  plate: string;
  /** The primary text colour of the theme, as `#rrggbb`. */
  text: string;
  /** Opacity of a link at its coloured end. */
  linkOpacity: number;
}

type Rgb = [number, number, number];

function toRgb(hex: string): Rgb {
  return [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16)) as Rgb;
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((raw) => {
    const channel = raw / 255;

    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as Rgb;

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function mix(from: Rgb, to: Rgb, share: number): Rgb {
  return from.map((channel, index) => channel * (1 - share) + to[index]! * share) as Rgb;
}

function contrast(first: Rgb, second: Rgb): number {
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [
    number,
    number,
  ];

  return (high + 0.05) / (low + 0.05);
}

/**
 * The colour itself when, drawn at `opacity` over the plate, it reaches 3:1 against it; otherwise
 * the colour blended with the text colour just enough to get there. Only `#rrggbb` is adjusted:
 * a token (accent, meaning colours) is already declared legible per theme.
 */
export function legibleColour(colour: string, palette: FlowPlate | null, opacity = 1): string {
  if (palette === null || !/^#[0-9a-f]{6}$/i.test(colour)) return colour;
  const plate = toRgb(palette.plate);
  const text = toRgb(palette.text);
  const base = toRgb(colour);
  const seen = (candidate: Rgb) => mix(plate, candidate, opacity);
  for (let step = 0; step <= 100; step += 1) {
    const candidate = mix(base, text, step / 100);
    if (contrast(seen(candidate), plate) >= MIN_CONTRAST) return toHex(candidate);
  }

  return toHex(text);
}

function subscribe(notify: () => void): () => void {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, {
    attributeFilter: ['data-theme', 'data-accent'],
    attributes: true,
  });

  return () => observer.disconnect();
}

/** "plate|text|opacity" of the current theme: a string, so that an unchanged theme is an unchanged snapshot. */
function snapshot(): string {
  const styles = getComputedStyle(document.documentElement);

  return ['--bg-surface-1', '--text-primary', '--flow-link-opacity']
    .map((name) => styles.getPropertyValue(name).trim())
    .join('|');
}

/**
 * The plate and text colours of the current theme and accent, read again when either changes; null
 * when the stylesheet does not give them as hex, in which case the colours are drawn as they are.
 */
export function useFlowPlate(): FlowPlate | null {
  const read = useSyncExternalStore(subscribe, snapshot, () => '||');

  return useMemo(() => {
    const [plate, text, opacity] = read.split('|');
    const linkOpacity = Number.parseFloat(opacity ?? '');
    if (!/^#[0-9a-f]{6}$/i.test(plate ?? '') || !/^#[0-9a-f]{6}$/i.test(text ?? '')) return null;

    return {
      plate: plate!,
      text: text!,
      linkOpacity: Number.isFinite(linkOpacity) ? linkOpacity : 1,
    };
  }, [read]);
}
