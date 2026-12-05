import {
  compareDecimals,
  decimalRatioForGeometry,
  isZeroDecimal,
  subtractDecimals,
} from '@/lib/decimal';

/**
 * Pixel geometry for the net-worth curve.
 *
 * The numbers produced here are coordinates inside an SVG viewBox, never a
 * financial figure: nothing computed in this file is shown to a reader. Every
 * amount on the screen - the headline, the hover tooltip and the tabular
 * alternative - is the canonical decimal string the backend produced. Turning
 * a decimal into a coordinate happens only after exact comparison and
 * subtraction, because a pixel has no cents.
 */

export interface PlotPoint {
  index: number;
  x: number;
  y: number;
}

export interface PlotArea {
  height: number;
  padding: number;
  width: number;
}

/**
 * Runs of consecutive computable points. A month without a figure breaks the
 * line instead of being drawn through, so a gap reads as a gap rather than as
 * a fall to zero.
 */
export function plotRuns(
  values: readonly (string | null)[],
  area: PlotArea,
  dates?: readonly string[],
  /** The scale of a chart that draws several series on one axis; by default the series' own. */
  bounds?: { highest: string; lowest: string },
): PlotPoint[][] {
  const known = values
    .map((value, index) => ({ index, value }))
    .filter((entry): entry is { index: number; value: string } => entry.value !== null);

  if (known.length === 0) {
    return [];
  }

  const lowest =
    bounds?.lowest ??
    known.reduce(
      (current, entry) => (compareDecimals(entry.value, current) < 0 ? entry.value : current),
      known[0].value,
    );
  const highest =
    bounds?.highest ??
    known.reduce(
      (current, entry) => (compareDecimals(entry.value, current) > 0 ? entry.value : current),
      known[0].value,
    );
  const span = subtractDecimals(highest, lowest);
  const usable = area.height - area.padding * 2;
  const step = values.length > 1 ? area.width / (values.length - 1) : 0;

  const placed = new Map<number, PlotPoint>(
    known.map((entry) => [
      entry.index,
      {
        index: entry.index,
        x: dates
          ? datePosition(dates, entry.index, area.width)
          : values.length > 1
            ? entry.index * step
            : area.width / 2,
        // A flat series has no span to scale against; it sits on the middle
        // line rather than dividing by zero.
        y: isZeroDecimal(span)
          ? area.padding + usable / 2
          : area.height -
            area.padding -
            decimalRatioForGeometry(subtractDecimals(entry.value, lowest), span) * usable,
      },
    ]),
  );

  const runs: PlotPoint[][] = [];
  let current: PlotPoint[] = [];
  for (let index = 0; index < values.length; index += 1) {
    const point = placed.get(index);
    if (point === undefined) {
      if (current.length > 0) {
        runs.push(current);
        current = [];
      }
      continue;
    }

    current.push(point);
  }

  if (current.length > 0) {
    runs.push(current);
  }

  return runs;
}

/**
 * Catmull-Rom spline as cubic Bézier commands. Coordinates only - never a
 * published figure. Control points stay within their segment's x range, so unevenly
 * spaced dates cannot make the line loop back in time.
 */
export function smoothPath(run: readonly PlotPoint[]): string {
  if (run.length === 0) {
    return '';
  }

  if (run.length === 1) {
    return `M${run[0].x},${run[0].y}`;
  }

  if (run.length === 2) {
    return `M${run[0].x},${run[0].y} L${run[1].x},${run[1].y}`;
  }

  const parts = [`M${run[0].x},${run[0].y}`];

  for (let index = 0; index < run.length - 1; index += 1) {
    const previous = run[index === 0 ? 0 : index - 1];
    const current = run[index];
    const next = run[index + 1];
    const after = run[index + 2] ?? next;
    const control1x = Math.min(current.x + (next.x - previous.x) / 6, next.x);
    const control1y = current.y + (next.y - previous.y) / 6;
    const control2x = Math.max(next.x - (after.x - current.x) / 6, current.x);
    const control2y = next.y - (after.y - current.y) / 6;
    parts.push(`C${control1x},${control1y} ${control2x},${control2y} ${next.x},${next.y}`);
  }

  return parts.join(' ');
}

/** Calendar timestamps affect SVG geometry only, never monetary source data. */
export function datePosition(dates: readonly string[], index: number, width: number): number {
  const start = Date.parse(dates[0]);
  const end = Date.parse(dates[dates.length - 1]);
  return start === end ? width / 2 : ((Date.parse(dates[index]) - start) / (end - start)) * width;
}

/** Hold the old balance until the change date; stop at the first missing date. */
export function stepAfterPath(run: readonly PlotPoint[], until?: number): string {
  if (run.length === 0) return '';
  const parts = [`M${run[0].x},${run[0].y}`];
  for (const point of run.slice(1)) parts.push(`H${point.x} V${point.y}`);
  if (until !== undefined) parts.push(`H${until}`);
  return parts.join(' ');
}
