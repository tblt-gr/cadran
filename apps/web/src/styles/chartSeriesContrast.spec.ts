import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const variables = readFileSync('src/styles/variables.css', 'utf8');

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light! + 0.05) / (dark! + 0.05);
}

describe('chart series palette', () => {
  const field = /--bg-page:\s*(#[0-9a-f]{6})/i.exec(variables)?.[1] ?? '#0a0a0b';

  it('declares eight series tokens, each at least 3:1 on the night field', () => {
    for (let index = 1; index <= 8; index += 1) {
      const color = new RegExp(`--chart-series-${index}:\\s*(#[0-9a-f]{6})`, 'i').exec(
        variables,
      )?.[1];
      expect(color, `--chart-series-${index}`).toBeDefined();
      expect(contrast(color!, field), `--chart-series-${index} on ${field}`).toBeGreaterThanOrEqual(
        3,
      );
    }
  });

  it('keeps the eight hues distinct', () => {
    const colors = [...variables.matchAll(/--chart-series-\d:\s*(#[0-9a-f]{6})/gi)].map(
      (m) => m[1],
    );
    expect(new Set(colors).size).toBe(8);
  });
});
