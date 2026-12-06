import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACCENTS } from '@/lib/appearance';

const css = `\n${readFileSync('src/styles/variables.css', 'utf8')}`.replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  if (start < 0) return {};
  const body = css.slice(start, css.indexOf('\n}', start));
  return Object.fromEntries(
    [...body.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]),
  );
}

type Rgb = [number, number, number];

function parse(value: string, under?: Rgb): Rgb {
  if (value.startsWith('#')) {
    return [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as Rgb;
  }
  const [r, g, b, a] = value.match(/[\d.]+/g)!.map(Number) as [number, number, number, number];
  return [r, g, b].map((channel, i) => channel * a + under![i]! * (1 - a)) as Rgb;
}

function parseChannels(hex: string): string {
  return parse(hex).join(', ');
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((raw) => {
    const channel = raw / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function hue([r, g, b]: Rgb): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const delta = max - min;
  const raw =
    max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return (raw * 60 + 360) % 360;
}

function hueGap(a: number, b: number): number {
  const gap = Math.abs(a - b) % 360;
  return Math.min(gap, 360 - gap);
}

function contrast(foreground: Rgb, background: Rgb): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light! + 0.05) / (dark! + 0.05);
}

const PLATES = [
  '--bg-page',
  '--bg-surface-1',
  '--bg-surface-2',
  '--bg-surface-hover',
  '--bg-selected',
];
const STATUSES = ['positive', 'negative', 'warning', 'info'];
const TEXT = [
  '--text-primary',
  '--text-secondary',
  '--text-muted',
  '--text-pending',
  '--accent',
  '--accent-strong',
  ...STATUSES.map((status) => `--${status}`),
];

/*
 * Hairline edges and the chart grid are decorative separators and carry no 3:1 requirement
 * (WCAG 1.4.11). The last two steps of the night allocation ramp predate this gate and are always
 * named by their legend; the dark theme stays as it was.
 */
describe('ambient light', () => {
  it('reaches every stop of --bg-ambient through the accent token, and every surface that paints it', () => {
    const stops = block(":root,\n[data-theme='dark']")['--bg-ambient']!.match(
      /rgba\(var\(--ambient-rgb\), [\d.]+\)/g,
    );
    expect(stops).toHaveLength(5);
    for (const accent of ACCENTS) {
      if (accent !== 'platine')
        expect(block(`[data-accent='${accent}']`)['--ambient-rgb']).toBeDefined();
    }
    for (const file of [
      'src/styles/global.css',
      'src/components/layout/header/Header.module.css',
      'src/components/ui/tabs-nav/TabsNav.module.css',
      'src/features/settings/interface/appearance/ThemeMockup.module.css',
    ]) {
      expect(readFileSync(file, 'utf8'), file).toContain('var(--bg-ambient)');
    }
  });
});

describe.each(['dark', 'light'] as const)('%s theme contrast', (theme) => {
  describe.each(ACCENTS)('with the %s accent', (accent) => {
    const tokens = {
      ...block(":root,\n[data-theme='dark']"),
      ...block(`[data-accent='${accent}']`),
      ...(theme === 'light' ? block("[data-theme='light']") : {}),
      ...(theme === 'light' ? block(`[data-theme='light'][data-accent='${accent}']`) : {}),
    };
    const color = (name: string, under?: Rgb) => parse(tokens[name]!, under);
    const check = (name: string, background: Rgb, on: string, minimum: number) =>
      expect(contrast(color(name), background), `${name} on ${on}`).toBeGreaterThanOrEqual(minimum);

    it('keeps text at 4.5:1 on every plate', () => {
      for (const plate of PLATES) {
        for (const name of TEXT) check(name, color(plate), plate, 4.5);
      }
      check('--chart-axis-text', color('--bg-surface-1'), '--bg-surface-1', 4.5);
      for (const status of STATUSES) {
        const soft = color(`--${status}-soft`, color('--bg-surface-1'));
        check(`--${status}`, soft, `--${status}-soft`, 4.5);
      }
      for (const fill of ['--bg-primary', '--bg-primary-hover']) {
        check('--text-on-primary', color(fill), fill, 4.5);
      }
    });

    it('keeps text at 4.5:1 on the brightest point of the light, which follows the accent', () => {
      if (theme === 'light') {
        expect(tokens['--bg-ambient']).toBe('none');
        return;
      }
      const peak = Number(
        /rgba\(var\(--ambient-rgb\), ([\d.]+)\) 0%/.exec(tokens['--bg-ambient']!)![1],
      );
      const light = parse(`rgba(${tokens['--ambient-rgb']}, ${peak})`, color('--bg-page'));
      if (accent === 'platine') expect(tokens['--ambient-rgb']).toBe('236, 224, 209');
      else expect(tokens['--ambient-rgb']).toBe(parseChannels(tokens['--accent']!));
      for (const name of TEXT) check(name, light, 'the brightest point of the light', 4.5);
    });

    it('keeps focus, controls and chart marks at 3:1', () => {
      const ramp = theme === 'light' ? [1, 2, 3, 4] : [1, 2];
      for (const plate of ['--bg-page', '--bg-surface-1']) {
        for (const name of [
          '--focus',
          '--bg-primary',
          ...[1, 2, 3, 4, 5, 6, 7, 8].map((index) => `--chart-series-${index}`),
        ]) {
          check(name, color(plate), plate, 3);
        }
      }
      // Allocation marks are only ever drawn on a data plate.
      for (const step of ramp) {
        check(`--chart-allocation-${step}`, color('--bg-surface-1'), '--bg-surface-1', 3);
      }
    });

    it('tints the light field with the accent, platine staying neutral', () => {
      if (theme === 'dark') return;
      const spread = (name: string) => {
        const channels = color(name);
        return Math.max(...channels) - Math.min(...channels);
      };
      for (const plate of PLATES) {
        if (accent === 'platine') expect(spread(plate), plate).toBeLessThanOrEqual(8);
        else expect(spread(plate), plate).toBeGreaterThanOrEqual(3);
      }
      if (accent === 'platine') expect(tokens['--bg-surface-1']).toBe('#ffffff');
      else expect(tokens['--bg-mobile-navigation']).toBe(tokens['--bg-surface-1']);
    });

    it('draws the picker swatch in the colour it applies, with eight distinct series', () => {
      expect(tokens[`--swatch-${accent}`]).toBe(tokens['--accent']);
      const series = [1, 2, 3, 4, 5, 6, 7, 8].map((index) => tokens[`--chart-series-${index}`]);
      expect(new Set(series).size).toBe(8);
    });

    it('keeps every series away from the accent hue and out of violet unless the accent is one', () => {
      const series = [1, 2, 3, 4, 5, 6, 7, 8].map((index) => color(`--chart-series-${index}`));
      const violetAccent = ['indigo', 'violet', 'orchidee'].includes(accent);
      for (const [index, rgb] of series.entries()) {
        if (!violetAccent) {
          expect(hue(rgb) >= 255 && hue(rgb) <= 300, `--chart-series-${index + 1}`).toBe(false);
        }
        if (accent !== 'platine') {
          expect(
            hueGap(hue(rgb), hue(color('--accent'))),
            `--chart-series-${index + 1} against the accent`,
          ).toBeGreaterThanOrEqual(25);
        }
      }
    });
  });
});
