import type { AnnualFlows } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { flowChartData, flowEntry, yearStartTicks } from './chartGeometry';
import { FlowsComposedChart } from './flows-chart/FlowsComposedChart';
import { flowTooltipLines } from './flowTooltipLines';
import { axisTickLabel } from '@/lib/monthLabel';

export function FlowsChart({ flows }: { flows: AnnualFlows }) {
  const { t, i18n } = useTranslation();
  const entries = flows.months.map(flowEntry);
  const linesFor = (key: string) => {
    const entry = entries.find((item) => item.key === key);
    return entry ? flowTooltipLines(entry, flows.assetCode, i18n.language, t) : [];
  };

  return (
    <FlowsComposedChart
      data={flowChartData(entries)}
      linesFor={linesFor}
      tickFormatter={(key) => axisTickLabel(key, i18n.language)}
      ticks={yearStartTicks(entries.map((entry) => entry.key))}
      title={t('reports.annual.charts.flows')}
    />
  );
}
