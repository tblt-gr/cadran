import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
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

  it('draws nothing for a series without any value', () => {
    renderChart([{ ...series[1], values: [null, null, null] }]);

    expect(document.querySelector('[data-series="b"]')!.querySelectorAll('path')).toHaveLength(0);
  });
});
