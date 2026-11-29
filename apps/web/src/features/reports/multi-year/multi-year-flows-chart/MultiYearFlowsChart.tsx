import { useTranslation } from 'react-i18next';
import { flowChartData, yearStartTicks } from '@/features/reports/annual/chartGeometry';
import { FlowsComposedChart } from '@/features/reports/annual/flows-chart/FlowsComposedChart';
import { flowTooltipLines } from '@/features/reports/annual/flowTooltipLines';
import {
  multiYearFlows,
  type MultiYearFlowsProps,
} from '@/features/reports/multi-year/multiYearChartData';
import { axisTickLabel } from '@/lib/monthLabel';

export function MultiYearFlowsChart(props: MultiYearFlowsProps) {
  const { t, i18n } = useTranslation();
  const { entries, monthly } = multiYearFlows(props);
  const linesFor = (key: string) => {
    const entry = entries.find((item) => item.key === key);
    return entry ? flowTooltipLines(entry, entry.assetCode, i18n.language, t) : [];
  };

  return (
    <FlowsComposedChart
      data={flowChartData(entries)}
      linesFor={linesFor}
      tickFormatter={(key) => (monthly ? axisTickLabel(key, i18n.language) : key)}
      ticks={
        monthly && entries.length > 0
          ? yearStartTicks(
              entries.map((entry) => entry.key),
              false,
            )
          : undefined
      }
      title={t('reports.multiYear.charts.flows')}
    />
  );
}
