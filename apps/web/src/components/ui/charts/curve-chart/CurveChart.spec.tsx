import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CurveChart, type CurvePoint } from './CurveChart';

afterEach(cleanup);

const points: CurvePoint[] = [
  {
    axisLabel: 'janv.',
    geometryValue: '100',
    hitLabel: 'janv., 100 €',
    key: '1',
    tooltipTitle: 'janvier',
    value: '100 €',
  },
  {
    axisLabel: 'févr.',
    geometryValue: null,
    hitLabel: 'févr.',
    key: '2',
    tooltipTitle: 'février',
    value: '-',
  },
  {
    axisLabel: 'mars',
    geometryValue: '300',
    hitLabel: 'mars, 300 €',
    key: '3',
    tooltipTitle: 'mars',
    value: '300 €',
  },
];

function renderChart(list = points) {
  return render(
    <CurveChart
      label="Courbe"
      points={list}
      timeAxisLabel="Axe des mois"
      valueAxisLabel="Valeurs"
    />,
  );
}

describe('CurveChart', () => {
  it('names the drawing and labels the axes with the caller strings', () => {
    renderChart();

    expect(screen.getByRole('img', { name: 'Courbe' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Axe des mois' }).textContent).toContain('janv.');
    expect(screen.getByRole('group', { name: 'Valeurs' }).textContent).toContain('300 €');
  });

  it('gives each chart its own gradient and fills its areas with it', () => {
    const chart = (label: string) => (
      <CurveChart label={label} points={points} timeAxisLabel="Mois" valueAxisLabel="Valeurs" />
    );
    render(
      <>
        {chart('Première')}
        {chart('Seconde')}
      </>,
    );

    const ids = ['Première', 'Seconde'].map((name) => {
      const svg = screen.getByRole('img', { name });
      const id = svg.querySelector('linearGradient')!.id;
      expect(id).toMatch(/^curve-area-[^:]+$/);
      const areas = svg.querySelectorAll('path[fill]');
      expect(areas.length).toBeGreaterThan(0);
      areas.forEach((area) => expect(area.getAttribute('fill')).toBe(`url(#${id})`));
      return id;
    });
    expect(new Set(ids).size).toBe(2);
  });

  it('gives a focus target only to computable points and shows the tooltip on focus', () => {
    renderChart();

    expect(screen.queryByRole('button', { name: 'févr.' })).toBeNull();
    act(() => screen.getByRole('button', { name: 'mars, 300 €' }).focus());
    expect(screen.getByRole('tooltip').textContent).toContain('300 €');
    fireEvent.blur(screen.getByRole('button', { name: 'mars, 300 €' }));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('draws no point when nothing is computable', () => {
    renderChart(points.map((point) => ({ ...point, geometryValue: null })));

    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('shows optional detail lines in the tooltip only', () => {
    renderChart(points.map((point) => ({ ...point, tooltipDetail: `note ${point.key}` })));

    expect(screen.queryByText('note 3')).toBeNull();
    act(() => screen.getByRole('button', { name: 'mars, 300 €' }).focus());
    expect(screen.getByRole('tooltip').textContent).toContain('note 3');
  });

  it('pins the tapped point on a screen that cannot hover and ignores emulated hover', () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === '(hover: none)',
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    try {
      const onSelect = vi.fn();
      const { container, rerender } = render(
        <CurveChart
          label="Courbe"
          onSelect={onSelect}
          points={points}
          timeAxisLabel="Axe des mois"
          valueAxisLabel="Valeurs"
        />,
      );
      const plot = container.querySelector<HTMLElement>('[class*="plotBody"]')!;
      Object.defineProperty(plot, 'clientWidth', { configurable: true, value: 620 });
      plot.getBoundingClientRect = () => ({ left: 0 }) as DOMRect;

      fireEvent.mouseMove(plot, { clientX: 620 });
      expect(screen.queryByRole('tooltip')).toBeNull();
      fireEvent.click(plot, { clientX: 620 });
      expect(onSelect).toHaveBeenCalledWith('3');

      rerender(
        <CurveChart
          label="Courbe"
          onSelect={onSelect}
          points={points}
          selectedKey="3"
          timeAxisLabel="Axe des mois"
          valueAxisLabel="Valeurs"
        />,
      );
      expect(screen.getByRole('tooltip').textContent).toContain('300 €');
    } finally {
      window.matchMedia = original;
    }
  });
});

it('marks the plot frame for the visual comparison mask', () => {
  const { container } = renderChart();

  expect(container.querySelector('[data-visual-mask]')).not.toBeNull();
});

it('makes step points keyboard reachable and preserves step geometry across a gap', () => {
  const { container } = render(
    <CurveChart
      label="Steps"
      points={points.map((point, index) => ({
        ...point,
        date: ['2026-10-01', '2026-10-10', '2026-10-31'][index],
      }))}
      interpolation="step-after"
      timeAxisLabel="Date"
      valueAxisLabel="Balance"
    />,
  );
  const hit = screen.getByRole('button', { name: 'mars, 300 €' });
  expect(hit.tabIndex).toBe(0);
  act(() => hit.focus());
  expect(screen.getByRole('tooltip').textContent).toContain('300 €');
  expect(
    [...container.querySelectorAll('svg path')].some((path) =>
      path.getAttribute('d')?.includes(' H186'),
    ),
  ).toBe(true);
});

it('constrains only step axes while retaining every digit in accessible labels and titles', () => {
  const exact = '12345678901234567890123456.123456789012345678901234 EUR';
  const list = points.map((point) => ({ ...point, value: exact }));
  const { container, rerender } = render(
    <CurveChart
      label="Balance"
      points={list}
      interpolation="step-after"
      timeAxisLabel="Date"
      valueAxisLabel="Exact balance"
    />,
  );
  expect(container.querySelector('[data-interpolation="step-after"]')).toBeTruthy();
  const axis = screen.getByRole('group', { name: 'Exact balance' });
  expect(axis.textContent).toContain(exact);
  expect(axis.querySelector('[title]')?.getAttribute('title')).toBe(exact);
  rerender(
    <CurveChart
      label="Balance"
      points={list}
      timeAxisLabel="Date"
      valueAxisLabel="Exact balance"
    />,
  );
  expect(container.querySelector('[data-interpolation="step-after"]')).toBeNull();
});

it('offers one dense-series target while preserving every computable date for the keyboard', () => {
  render(
    <CurveChart
      label="Historique"
      points={points}
      timeAxisLabel="Dates"
      valueAxisLabel="Solde"
      interaction="series"
      interpolation="step-after"
    />,
  );
  const cursor = screen.getByRole('slider', { name: 'Historique' });
  expect(screen.queryAllByRole('button')).toHaveLength(0);
  act(() => cursor.focus());
  expect(cursor.getAttribute('aria-valuetext')).toBe('janv., 100 €');
  fireEvent.keyDown(cursor, { key: 'ArrowRight' });
  expect(cursor.getAttribute('aria-valuetext')).toBe('mars, 300 €');
  expect(screen.getByRole('tooltip').textContent).toContain('300 €');
  fireEvent.keyDown(cursor, { key: 'Home' });
  expect(cursor.getAttribute('aria-valuetext')).toBe('janv., 100 €');
});
