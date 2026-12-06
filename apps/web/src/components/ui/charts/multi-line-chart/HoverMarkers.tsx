import curve from '@/components/ui/charts/curve-chart/CurveChart.module.css';
import type { PlotPoint } from '@/components/ui/charts/curve-chart/plotGeometry';
import { AREA } from '@/components/ui/charts/curve-chart/plotLayout';

interface HoverMarkersProps {
  activeIndex: number;
  /** Each visible series with its drawn runs; a date inside a gap has no point, so no dot. */
  drawn: readonly { line: { key: string; color: string }; runs: PlotPoint[][] }[];
  highlightedKey: string | null;
}

/** One dot per visible line at the active date, in the style of the net worth curve marker. */
export function HoverMarkers({ activeIndex, drawn, highlightedKey }: HoverMarkersProps) {
  return drawn.map(({ line, runs }) => {
    const point = runs.flat().find((candidate) => candidate.index === activeIndex);
    return point === undefined ? null : (
      <span
        className={curve.marker}
        data-dim={highlightedKey !== null && highlightedKey !== line.key ? '' : undefined}
        data-marker={line.key}
        key={`marker-${line.key}`}
        style={{
          background: line.color,
          left: `${(point.x / AREA.width) * 100}%`,
          top: `${(point.y / AREA.height) * 100}%`,
        }}
      />
    );
  });
}
