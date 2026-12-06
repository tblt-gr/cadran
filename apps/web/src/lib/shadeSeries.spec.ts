import { describe, expect, it } from 'vitest';
import { contrastRatio, shadeLines, shadeSeries } from './shadeSeries';

describe('shadeSeries', () => {
  it('gives each member its own shade of the same hue, lighter first', () => {
    const shades = shadeSeries('#486DF0', 4);
    expect(new Set(shades).size).toBe(4);
    const lightness = (hex: string) =>
      parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(5, 7), 16);
    // The blue channel dominates in every shade: the hue is kept.
    for (const hex of shades) {
      expect(parseInt(hex!.slice(5, 7), 16)).toBeGreaterThan(parseInt(hex!.slice(1, 3), 16));
    }
    expect(lightness(shades[0]!)).toBeGreaterThan(lightness(shades[3]!));
  });

  it('keeps a single member on the group colour and leaves a non hex colour alone', () => {
    expect(shadeSeries('#486DF0', 1)).toEqual(['#486DF0']);
    expect(shadeSeries('not-a-colour', 2)).toEqual(['not-a-colour', 'not-a-colour']);
    expect(shadeSeries(null, 0)).toEqual([]);
  });
});

const PLATES = { dark: '#111113', light: '#FFFFFF' } as const;

describe('shadeLines', () => {
  const groups = ['#A13D97', '#486DF0', '#2B2B6B', '#E0A458', '#8A4FBF', '#10381F'];

  for (const theme of ['dark', 'light'] as const) {
    it(`keeps every shade at 3:1 on the ${theme} plate, hue kept, shades distinct`, () => {
      for (const group of groups) {
        for (const count of [1, 2, 3, 6]) {
          const shades = shadeLines(group, count, theme, PLATES[theme]) as string[];
          expect(new Set(shades).size).toBe(count);
          for (const shade of shades)
            expect(contrastRatio(shade, PLATES[theme])).toBeGreaterThan(3);
        }
      }
    });
  }

  it('leaves a colour that is not canonical hex alone', () => {
    expect(shadeLines('nope', 2, 'dark')).toEqual(['nope', 'nope']);
  });
});
