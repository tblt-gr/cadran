import type { ReactNode } from 'react';
import { useId, useState } from 'react';
import { compareDecimals } from '@/lib/decimal';
import { useMediaQuery } from '@/hooks/use-media-query';
import curve from '@/components/ui/charts/curve-chart/CurveChart.module.css';
import {
  datePosition,
  plotRuns,
  smoothPath,
  type PlotPoint,
} from '@/components/ui/charts/curve-chart/plotGeometry';
import {
  AREA,
  nearestByX,
  tickIndices,
  yLevels,
} from '@/components/ui/charts/curve-chart/plotLayout';
import { SeriesCursor } from '@/components/ui/charts/curve-chart/series-cursor/SeriesCursor';
import { HoverMarkers } from './HoverMarkers';
import styles from './MultiLineChart.module.css';

export interface LineSeries {
  key: string;
  label: string;
  /** Any CSS colour, hex or a `var(--token)`. */
  color: string;
  /** Exact decimal strings placing the line, one per date; null leaves a gap, never a zero. */
  values: (string | null)[];
  /** The exact figure of each date as shown, on the axis and in the tooltip. */
  figures: ReactNode[];
  /** Drawn dashed: a line that has no colour of its own to be told apart by. */
  dashed?: boolean;
}

interface MultiLineChartProps {
  label: string;
  timeAxisLabel: string;
  valueAxisLabel: string;
  /** ISO calendar dates, oldest first: one position each, proportional to the calendar. */
  dates: readonly string[];
  /** Short label of each date for the time axis and the tooltip heading. */
  dateLabels: readonly string[];
  /** Announced for each date when the cursor reaches it. */
  hitLabels: readonly string[];
  /** The series drawn; a hidden series is simply absent. */
  series: readonly LineSeries[];
  /** The series the reader points at in the legend: the others dim. */
  highlightedKey?: string | null;
}

/**
 * Several lines on one shared scale, with one cursor over the dates. A sibling of CurveChart: same
 * plot frame, axes, guide, tooltip, stroke classes and smoothed line shape, one line per series;
 * the soft area is drawn only when a single series is shown.
 */
export function MultiLineChart({
  label,
  timeAxisLabel,
  valueAxisLabel,
  dates,
  dateLabels,
  hitLabels,
  series,
  highlightedKey = null,
}: MultiLineChartProps) {
  const gradientId = `multi-line-area-${useId().replaceAll(':', '')}`;
  const noHover = useMediaQuery('(hover: none)');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const known = series.flatMap((line) => line.values.filter((value) => value !== null));
  const bounds =
    known.length === 0
      ? undefined
      : {
          lowest: known.reduce((low, value) => (compareDecimals(value, low) < 0 ? value : low)),
          highest: known.reduce((high, value) => (compareDecimals(value, high) > 0 ? value : high)),
        };
  const xAt = (index: number) => datePosition(dates, index, AREA.width);
  const drawn = series.map((line) => ({
    line,
    runs: plotRuns(line.values, AREA, dates, bounds),
  }));
  // Every drawn point, tagged with its series, so the vertical axis labels real figures.
  const tagged = drawn.flatMap(({ line, runs }, seriesIndex) =>
    runs
      .flat()
      .map((point) => ({ ...point, index: seriesIndex * dates.length + point.index, line })),
  );
  const axis = yLevels(tagged).map((level) => ({
    figure: tagged.find((point) => point.index === level.index)?.line.figures[
      level.index % dates.length
    ],
    key: level.index,
    y: level.y,
  }));
  const columns: PlotPoint[] = dates.map((_, index) => ({ index, x: xAt(index), y: 0 }));
  const at = activeIndex === null ? null : (columns[activeIndex] ?? null);

  return (
    <div className={curve.frame} data-no-swipe data-visual-mask>
      <div className={curve.yAxis} role="group" aria-label={valueAxisLabel}>
        <span aria-hidden="true" className={curve.ySizer}>
          {axis.map((level) => (
            <span key={`y-size-${level.key}`}>{level.figure}</span>
          ))}
        </span>
        {axis.map((level) => (
          <span
            className={curve.yTick}
            key={`y-${level.key}`}
            style={{ top: `${(level.y / AREA.height) * 100}%` }}
          >
            {level.figure}
          </span>
        ))}
      </div>
      <div
        className={curve.plotBody}
        onClick={(event) => {
          if (!noHover) return;
          const rect = event.currentTarget.getBoundingClientRect();
          setActiveIndex(nearestByX(columns, event.clientX, rect.width, rect.left));
        }}
        onMouseLeave={() => {
          if (!noHover) setActiveIndex(null);
        }}
        onMouseMove={(event) => {
          if (noHover) return;
          const rect = event.currentTarget.getBoundingClientRect();
          setActiveIndex(nearestByX(columns, event.clientX, rect.width, rect.left));
        }}
      >
        <svg
          aria-label={label}
          className={curve.plot}
          preserveAspectRatio="none"
          role="img"
          viewBox={`0 0 ${AREA.width} ${AREA.height}`}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop className={curve.areaTop} offset="0" />
              <stop className={curve.areaBottom} offset="1" />
            </linearGradient>
          </defs>
          <g className={curve.grid}>
            <path d={axis.map((level) => `M0 ${level.y}H${AREA.width}`).join('')} />
          </g>
          {/* One series is the same picture as the net worth curve, soft area included. */}
          {drawn.length === 1
            ? drawn[0].runs.map((run) => (
                <path
                  className={curve.area}
                  d={`${smoothPath(run)} L${run[run.length - 1].x},${AREA.height} L${run[0].x},${AREA.height} Z`}
                  fill={`url(#${gradientId})`}
                  key={`area-${run[0].index}`}
                />
              ))
            : null}
          {drawn.map(({ line, runs }) => (
            <g
              data-dim={highlightedKey !== null && highlightedKey !== line.key ? '' : undefined}
              data-series={line.key}
              key={line.key}
            >
              {runs.map((run) => (
                <path
                  className={curve.line}
                  d={smoothPath(run)}
                  key={`line-${run[0].index}`}
                  style={{ stroke: line.color }}
                  strokeDasharray={line.dashed ? '6 5' : undefined}
                />
              ))}
              {runs
                .filter((run) => run.length === 1)
                .map((run) => (
                  <circle
                    className={curve.point}
                    cx={run[0].x}
                    cy={run[0].y}
                    style={{ fill: line.color, stroke: line.color }}
                    key={`point-${run[0].index}`}
                    r="4"
                  />
                ))}
            </g>
          ))}
        </svg>
        <SeriesCursor
          label={label}
          labels={[...hitLabels]}
          placed={columns}
          activeIndex={activeIndex}
          onChange={setActiveIndex}
          plotWidth={AREA.width}
        />
        {at === null ? null : (
          <>
            <span className={curve.guide} style={{ left: `${(at.x / AREA.width) * 100}%` }} />
            <HoverMarkers activeIndex={at.index} drawn={drawn} highlightedKey={highlightedKey} />
            <div
              className={`${curve.tooltip} ${styles.tooltip}`}
              data-edge={
                at.x / AREA.width < 0.18 ? 'start' : at.x / AREA.width > 0.82 ? 'end' : 'mid'
              }
              data-side="below"
              role="tooltip"
              style={{ left: `${(at.x / AREA.width) * 100}%`, top: 0 }}
            >
              <span className={curve.tooltipTitle}>{dateLabels[at.index]}</span>
              <ul className={styles.rows}>
                {series.map((line) => (
                  <li key={line.key}>
                    <span
                      aria-hidden="true"
                      className={styles.swatch}
                      style={{ color: line.color }}
                    />
                    <span className={styles.rowLabel}>{line.label}</span>
                    <span className={curve.tooltipValue}>{line.figures[at.index]}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
      <div className={curve.xAxis} role="group" aria-label={timeAxisLabel}>
        {tickIndices(dates.length).map((index, order, ticks) => (
          <span
            className={curve.xTick}
            data-edge={order === 0 ? 'start' : order === ticks.length - 1 ? 'end' : 'mid'}
            key={`x-${index}`}
            style={{ left: `${(xAt(index) / AREA.width) * 100}%` }}
          >
            {dateLabels[index]}
          </span>
        ))}
      </div>
    </div>
  );
}
