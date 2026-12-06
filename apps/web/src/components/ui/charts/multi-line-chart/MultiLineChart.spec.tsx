import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import curve from '@/components/ui/charts/curve-chart/CurveChart.module.css';
import { MultiLineChart, type LineSeries } from './MultiLineChart';

afterEach(cleanup);

const dates = ['2026-01-31', '2026-02-28', '2026-03-31'];
const series: LineSeries[] = [
  {
    key: 'a',
    label: 'PEA',
    color: '#6fa8dc',
    values: ['100', '200', '300'],
    figures: ['100 €', '200 €', '300 €'],
  },
  {
    key: 'b',
    label: 'CTO',
    color: '#e0a458',
    values: ['50', null, '80'],
    figures: ['50 €', '-', '80 €'],
  },
];

function renderChart(list = series, highlightedKey: string | null = null) {
  return render(
    <MultiLineChart
      dateLabels={['31/01/2026', '28/02/2026', '31/03/2026']}
      dates={dates}
      highlightedKey={highlightedKey}
      hitLabels={['31 janvier', '28 février', '31 mars']}
      label="Valeurs"
      series={list}
      timeAxisLabel="Dates"
      valueAxisLabel="Montants"
    />,
  );
}

describe('MultiLineChart', () => {
  it('draws one line per series and breaks a line at a gap instead of dropping to zero', () => {
    renderChart();

    const pea = document.querySelector('[data-series="a"]')!;
    const cto = document.querySelector('[data-series="b"]')!;
    expect(pea.querySelectorAll('path')).toHaveLength(1);
    // CTO has a value, a gap, a value: two runs, each alone, drawn as marks.
    expect(cto.querySelectorAll('circle')).toHaveLength(2);
    expect(cto.querySelectorAll('path')).toHaveLength(2);
  });

  it('draws the smoothed shape of the net worth curve, with no stairs', () => {
    renderChart();

    const path = document.querySelector('[data-series="a"] path')!.getAttribute('d')!;
    expect(path).toMatch(/^M[^HVL]+C[^HVL]+$/);
  });

  it('draws nothing from a value into a gap, and keeps a lone point as a dot', () => {
    renderChart([{ ...series[1], values: ['50', '80', null] }]);
    const run = document.querySelector('[data-series="b"] path')!.getAttribute('d')!;
    // The line ends on the last valued date, not on the missing one.
    expect(run).toMatch(/L[\d.]+,[\d.]+$/);
    expect(run).not.toContain('H');
    cleanup();

    renderChart([{ ...series[1], values: ['50', null, null] }]);
    expect(document.querySelectorAll('[data-series="b"] circle')).toHaveLength(1);
  });

  it('puts every series on one scale: the lowest value of the smaller series sits under the larger one', () => {
    renderChart();

    const circle = document.querySelector('[data-series="b"] circle')!;
    const cy = Number(circle.getAttribute('cy'));
    // 50 is the lowest of all the values, at the bottom of the plot, not the middle of its own range.
    expect(cy).toBeGreaterThan(140);
  });

  it('dims the other series while one is highlighted', () => {
    renderChart(series, 'a');

    expect(document.querySelector('[data-series="a"]')!.hasAttribute('data-dim')).toBe(false);
    expect(document.querySelector('[data-series="b"]')!.hasAttribute('data-dim')).toBe(true);
  });

  it('labels the axes and shows the exact figures of a date in a tooltip reached by keyboard', () => {
    renderChart();

    expect(screen.getByRole('group', { name: 'Dates' }).textContent).toContain('31/01/2026');
    const cursor = screen.getByRole('slider', { name: 'Valeurs' });
    fireEvent.focus(cursor);
    fireEvent.keyDown(cursor, { key: 'ArrowRight' });

    const tooltip = screen.getByRole('tooltip');
    expect(within(tooltip).getByText('28/02/2026')).toBeTruthy();
    expect(within(tooltip).getByText('200 €')).toBeTruthy();
    expect(within(tooltip).getByText('-')).toBeTruthy();
    expect(cursor.getAttribute('aria-valuetext')).toBe('28 février');
  });

  it('draws a dot on every visible line at the cursor date, none on a gap or a hidden series', () => {
    renderChart();
    expect(document.querySelectorAll('[data-marker]')).toHaveLength(0);

    const cursor = screen.getByRole('slider', { name: 'Valeurs' });
    fireEvent.focus(cursor);
    const dots = () => [...document.querySelectorAll<HTMLElement>('[data-marker]')];
    expect(dots().map((dot) => dot.dataset.marker)).toEqual(['a', 'b']);
    expect(dots()[0].style.background).toContain('rgb(111, 168, 220)');
    expect(dots()[0].classList.contains(curve.marker)).toBe(true);

    fireEvent.keyDown(cursor, { key: 'ArrowRight' });
    expect(dots().map((dot) => dot.dataset.marker)).toEqual(['a']);
    expect(dots()[0].style.left).toBe(
      document.querySelector<HTMLElement>(`.${curve.guide}`)!.style.left,
    );

    cleanup();
    renderChart([series[1]]);
    const lone = screen.getByRole('slider', { name: 'Valeurs' });
    fireEvent.focus(lone);
    fireEvent.keyDown(lone, { key: 'ArrowRight' });
    expect(document.querySelectorAll('[data-marker]')).toHaveLength(0);
  });

  it('draws nothing for a series without any value', () => {
    renderChart([{ ...series[1], values: [null, null, null] }]);

    expect(document.querySelector('[data-series="b"]')!.querySelectorAll('path')).toHaveLength(0);
  });

  it('draws a line with the stroke, caps, dots and opacity of the net worth curve', () => {
    renderChart(series.map((line) => ({ ...line, color: 'var(--accent)' })));

    const line = document.querySelector('[data-series="a"] path')!;
    const dot = document.querySelector('[data-series="b"] circle')!;
    expect(line.getAttribute('class')).toBe(curve.line);
    expect(dot.getAttribute('class')).toBe(curve.point);
    expect((line as SVGPathElement).style.stroke).toBe('var(--accent)');
    expect((dot as SVGCircleElement).style.fill).toBe('var(--accent)');
  });

  it('adds the soft area of the curve under a single series only, and dashes a dashed one', () => {
    renderChart([{ ...series[0], dashed: true }]);
    expect(document.querySelectorAll(`path.${curve.area}`)).toHaveLength(1);
    expect(document.querySelector('[data-series="a"] path')!.getAttribute('stroke-dasharray')).toBe(
      '6 5',
    );
    cleanup();

    renderChart();
    expect(document.querySelectorAll(`path.${curve.area}`)).toHaveLength(0);
    expect(document.querySelector('[data-series="a"] path')!.hasAttribute('stroke-dasharray')).toBe(
      false,
    );
  });

  it('keeps a smooth curve through dense, irregular and flat then jump dates without overshoot', () => {
    const days = Array.from({ length: 120 }, (_, index) =>
      new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
    );
    // Flat for a long stretch, a jump, then two close dates after a long gap.
    const values = days.map((_, index) => (index < 60 ? '100' : index < 118 ? '400' : '420'));
    const irregular = ['2026-01-01', '2026-01-02', '2026-03-01', '2026-03-02'];
    for (const [dateList, list] of [
      [days, values],
      [irregular, ['10', '20', '20', '30']],
    ] as const) {
      render(
        <MultiLineChart
          dateLabels={[...dateList]}
          dates={dateList}
          hitLabels={[...dateList]}
          label="Dense"
          series={[
            { key: 'x', label: 'X', color: 'var(--accent)', values: [...list], figures: [...list] },
          ]}
          timeAxisLabel="Dates"
          valueAxisLabel="Montants"
        />,
      );
      const d = document.querySelector('[data-series="x"] path')!.getAttribute('d')!;
      const numbers = [
        ...d.matchAll(/C([\d.-]+),([\d.-]+) ([\d.-]+),([\d.-]+) ([\d.-]+),([\d.-]+)/g),
      ];
      expect(numbers.length).toBe(dateList.length - 1);
      const ys = numbers.flatMap((m) => [Number(m[2]), Number(m[4]), Number(m[6])]);
      const area = document.querySelector<SVGElement>('svg')!.getAttribute('viewBox')!.split(' ');
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...ys)).toBeLessThanOrEqual(Number(area[3]));
      // The control points never leave the band of their segment's end values: no bump.
      numbers.forEach((m, index) => {
        const [start, end] = [
          Number(index === 0 ? d.match(/^M[\d.-]+,([\d.-]+)/)![1] : numbers[index - 1][6]),
          Number(m[6]),
        ];
        const [low, high] = [Math.min(start, end), Math.max(start, end)];
        expect(Number(m[2])).toBeGreaterThanOrEqual(low - 1e-6);
        expect(Number(m[2])).toBeLessThanOrEqual(high + 1e-6);
        expect(Number(m[4])).toBeGreaterThanOrEqual(low - 1e-6);
        expect(Number(m[4])).toBeLessThanOrEqual(high + 1e-6);
      });
      cleanup();
    }
  });
});
