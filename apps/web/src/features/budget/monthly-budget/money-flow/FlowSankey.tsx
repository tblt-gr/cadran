import { Suspense } from 'react';
import { SkeletonChartArea } from '@/components/ui/skeleton/Skeleton';
import { useBoxSize } from '@/hooks/use-box-size';
import { useMediaQuery } from '@/hooks/use-media-query';
import { lazyComponent } from '@/lib/lazyComponent';
import type { FlowDrawLink, FlowDrawNode } from './flowDrawing';
import styles from './FlowSankey.module.css';

// recharts stays out of the monthly budget route chunk: it loads with the first Sankey drawn.
const FlowSankeyChart = lazyComponent(() => import('./FlowSankeyChart'), 'FlowSankeyChart');

interface FlowSankeyProps {
  columns: number;
  links: FlowDrawLink[];
  nodes: FlowDrawNode[];
  onToggle: (id: string) => void;
  showTransactions: (label: string) => string;
  title: string;
  /** Rows of the busiest column: the chart grows with it so labels stay readable. */
  rows: number;
}

/** SVG pixels of a node's pointer target: the WCAG minimum, and the touch size on a coarse pointer. */
const FINE_TARGET = 24;
const TOUCH_TARGET = 44;
const ROW_GAP = 20;
const MIN_HEIGHT = 280;

/** The Sankey filling the card width, measured once mounted. */
export function FlowSankey({
  columns,
  links,
  nodes,
  onToggle,
  rows,
  showTransactions,
  title,
}: FlowSankeyProps) {
  const { ref, size } = useBoxSize();
  const target = useMediaQuery('(pointer: coarse)') ? TOUCH_TARGET : FINE_TARGET;
  const height = Math.max(MIN_HEIGHT, rows * (target + ROW_GAP));

  return (
    <div className={styles.plot} data-visual-mask ref={ref}>
      {size.width > 0 ? (
        <Suspense fallback={<SkeletonChartArea />}>
          <FlowSankeyChart
            columns={columns}
            height={height}
            links={links}
            nodes={nodes}
            onToggle={onToggle}
            showTransactions={showTransactions}
            target={target}
            title={title}
            width={size.width}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
