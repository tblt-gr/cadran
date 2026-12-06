import { describe, expect, it } from 'vitest';
import { plotRuns, smoothPath, stepAfterPath, type PlotArea } from './plotGeometry';

const area: PlotArea = { height: 100, padding: 10, width: 300 };

describe('plotRuns', () => {
  it('places the lowest value at the bottom and the highest at the top', () => {
    const runs = plotRuns(['100', '200', '300'], area);

    expect(runs).toHaveLength(1);
    expect(runs[0].map((point) => [point.x, point.y])).toEqual([
      [0, 90],
      [150, 50],
      [300, 10],
    ]);
  });

  it('breaks the line on a month without a figure instead of drawing through zero', () => {
    const runs = plotRuns(['100', null, '300'], area);

    expect(runs.map((run) => run.map((point) => point.index))).toEqual([[0], [2]]);
  });

  it('draws a flat series on the middle line rather than dividing by zero', () => {
    const runs = plotRuns(['500', '500'], area);

    expect(runs[0].map((point) => point.y)).toEqual([50, 50]);
  });

  it('returns nothing when no point is computable', () => {
    expect(plotRuns([null, null], area)).toEqual([]);
  });

  it('scales a series that crosses zero', () => {
    const runs = plotRuns(['-100', '0', '100'], area);

    expect(runs[0].map((point) => [point.x, point.y])).toEqual([
      [0, 90],
      [150, 50],
      [300, 10],
    ]);
  });
});

describe('smoothPath', () => {
  it('turns a three-point run into a cubic starting at M', () => {
    const path = smoothPath(plotRuns(['100', '200', '300'], area)[0]);

    expect(path.startsWith('M')).toBe(true);
    expect(path).toContain('C');
    expect(path.includes('L') && !path.includes('C')).toBe(false);
  });

  it('never runs backwards in time between unevenly spaced dates', () => {
    const path = smoothPath([
      { index: 0, x: 0, y: 10 },
      { index: 1, x: 280, y: 30 },
      { index: 2, x: 290, y: 20 },
      { index: 3, x: 300, y: 40 },
    ]);
    const segments = path.split('C').slice(1);
    let start = 0;
    for (const segment of segments) {
      const xs = segment
        .trim()
        .split(' ')
        .map((pair) => Number(pair.split(',')[0]));
      for (const x of xs) {
        expect(x).toBeGreaterThanOrEqual(start);
        expect(x).toBeLessThanOrEqual(xs[2]);
      }
      start = xs[2];
    }
  });

  it('never overshoots in value between two close dates next to far ones', () => {
    const run = [
      { index: 0, x: 0, y: 100 },
      { index: 1, x: 280, y: 20 },
      { index: 2, x: 290, y: 18 },
      { index: 3, x: 300, y: 18 },
    ];
    const numbers = (segment: string) => segment.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
    const segments = smoothPath(run).split('C').slice(1);
    segments.forEach((segment, index) => {
      const [, c1y, , c2y] = numbers(segment);
      const low = Math.min(run[index].y, run[index + 1].y);
      const high = Math.max(run[index].y, run[index + 1].y);
      expect(c1y).toBeGreaterThanOrEqual(low - 1e-9);
      expect(c1y).toBeLessThanOrEqual(high + 1e-9);
      expect(c2y).toBeGreaterThanOrEqual(low - 1e-9);
      expect(c2y).toBeLessThanOrEqual(high + 1e-9);
    });
  });

  it('draws nothing, a move, or a line for shorter runs', () => {
    expect(smoothPath([])).toBe('');
    expect(smoothPath([{ index: 0, x: 10, y: 20 }])).toBe('M10,20');
    expect(
      smoothPath([
        { index: 0, x: 0, y: 10 },
        { index: 1, x: 20, y: 30 },
      ]),
    ).toBe('M0,10 L20,30');
  });
});

it('keeps a deposit flat until its effective date, with calendar-spaced positions', () => {
  const runs = plotRuns(['1000', '1400', '1400'], area, ['2026-10-01', '2026-10-10', '2026-10-31']);
  expect(runs[0].map((point) => point.x)).toEqual([0, 90, 300]);
  expect(stepAfterPath(runs[0])).toBe('M0,90 H90 V10 H300 V10');
});
it('holds a known balance only until the missing date', () => {
  const runs = plotRuns(['1000', null, '1400'], area, ['2026-10-01', '2026-10-10', '2026-10-31']);
  expect(stepAfterPath(runs[0], 90)).toBe('M0,90 H90');
  expect(stepAfterPath(runs[1])).toBe('M300,10');
});
