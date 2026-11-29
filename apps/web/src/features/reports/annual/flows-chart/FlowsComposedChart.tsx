import { Bar, ComposedChart, Line, Tooltip, XAxis } from 'recharts';
import { ExactTooltip } from '@/features/reports/annual/ExactTooltip';
import { prefersReducedMotion, type FlowPoint } from '@/features/reports/annual/chartGeometry';
import { useBoxSize } from '@/hooks/use-box-size';
import styles from './FlowsComposedChart.module.css';

export const FLOW_CHART_COLORS = {
  cashIncome: 'var(--positive)',
  budgetExpenses: 'var(--negative)',
  budgetSurplus: 'var(--chart-allocation-1)',
} as const;

export const FLOW_BAR_SERIES = [
  { dataKey: 'cashIncome', fill: FLOW_CHART_COLORS.cashIncome, stackId: 'flows' },
  { dataKey: 'budgetExpenses', fill: FLOW_CHART_COLORS.budgetExpenses, stackId: 'flows' },
] as const;

/** Recharts' positive/negative stack keeps one time bucket on either side of zero. */
export const FLOW_CHART_STACK_OFFSET = 'sign' as const;

export const FLOW_SURPLUS_SERIES = {
  dataKey: 'budgetSurplus',
  stroke: FLOW_CHART_COLORS.budgetSurplus,
} as const;

interface FlowsComposedChartProps {
  /** Scaled for geometry only; the tooltip shows the exact figures. */
  data: FlowPoint[];
  linesFor: (key: string) => string[];
  tickFormatter: (key: string) => string;
  ticks?: string[] | undefined;
  title: string;
}

/** Income and expense bars on either side of zero, with the surplus as a line. */
export function FlowsComposedChart({
  data,
  linesFor,
  tickFormatter,
  ticks,
  title,
}: FlowsComposedChartProps) {
  const { ref, size } = useBoxSize();

  return (
    <div className={styles.flows} ref={ref}>
      {size.width > 0 ? (
        <ComposedChart
          accessibilityLayer
          data={data}
          height={220}
          role="img"
          stackOffset={FLOW_CHART_STACK_OFFSET}
          title={title}
          width={size.width}
        >
          <XAxis dataKey="key" interval={0} tickFormatter={tickFormatter} ticks={ticks} />
          <Tooltip content={<ExactTooltip linesFor={linesFor} />} />
          {FLOW_BAR_SERIES.map((series) => (
            <Bar
              className={`flow-bar-${series.dataKey}`}
              dataKey={series.dataKey}
              fill={series.fill}
              isAnimationActive={!prefersReducedMotion()}
              key={series.dataKey}
              stackId={series.stackId}
            />
          ))}
          <Line
            dataKey={FLOW_SURPLUS_SERIES.dataKey}
            dot={false}
            isAnimationActive={!prefersReducedMotion()}
            stroke={FLOW_SURPLUS_SERIES.stroke}
            type="monotone"
          />
        </ComposedChart>
      ) : null}
    </div>
  );
}
