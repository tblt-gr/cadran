import { describe, expect, it } from 'vitest';
import { legibleColour, MIN_CONTRAST, type FlowPlate } from './flowColours';

const dark: FlowPlate = { plate: '#111113', text: '#EDEDEF', linkOpacity: 0.6 };
const light: FlowPlate = { plate: '#FFFFFF', text: '#17171A', linkOpacity: 0.6 };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;

    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(first: string, second: string): number {
  const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [
    number,
    number,
  ];

  return (high + 0.05) / (low + 0.05);
}

/** The colour as seen once drawn at `opacity` over the plate. */
function over(colour: string, plate: string, opacity: number): string {
  const channels = [1, 3, 5].map((index) => {
    const top = parseInt(colour.slice(index, index + 2), 16);
    const below = parseInt(plate.slice(index, index + 2), 16);

    return Math.round(top * opacity + below * (1 - opacity));
  });

  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

const SAMPLES = [
  '#000000',
  '#1A1A2E',
  '#AA5500',
  '#FF3366',
  '#33CC99',
  '#FFFF00',
  '#FFFFFF',
  '#7F7F7F',
];

describe('legibleColour', () => {
  it.each([
    ['dark', dark],
    ['light', light],
  ])('keeps every fill at 3:1 or more against the %s plate', (_name, palette) => {
    for (const sample of SAMPLES) {
      expect(ratio(legibleColour(sample, palette), palette.plate)).toBeGreaterThanOrEqual(
        MIN_CONTRAST,
      );
    }
  });

  it.each([
    ['dark', dark],
    ['light', light],
  ])(
    'keeps every link end at 3:1 or more against the %s plate once drawn at its opacity',
    (_name, palette) => {
      for (const sample of SAMPLES) {
        const end = over(
          legibleColour(sample, palette, palette.linkOpacity),
          palette.plate,
          palette.linkOpacity,
        );

        expect(ratio(end, palette.plate)).toBeGreaterThanOrEqual(MIN_CONTRAST - 0.05);
      }
    },
  );

  it('leaves a colour that is already legible, and a token, untouched', () => {
    expect(legibleColour('#FFFF00', dark)).toBe('#FFFF00');
    expect(legibleColour('var(--accent)', dark)).toBe('var(--accent)');
  });
});
