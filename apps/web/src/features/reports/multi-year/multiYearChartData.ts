import type { AnnualReport, MultiYearReport } from '@cadran/api-client';
import { firstDataMonth, fromFirstDataMonth } from '@/features/reports/annual/annualColumns';
import { flowEntry, type FlowEntry } from '@/features/reports/annual/chartGeometry';

export const NET_WORTH_ID = 'endNetWorth';

export interface MultiYearChartsProps {
  annualReports?: AnnualReport[];
  report: MultiYearReport;
}

/** The flows are read per month, or one bar per year. */
export interface MultiYearFlowsProps extends MultiYearChartsProps {
  byYear: boolean;
}

export function columnLookup(report: MultiYearReport, id: string) {
  return report.columns.find((column) => column.id === id) ?? null;
}

function flowAssetCode(annualReports: AnnualReport[] | undefined, report: MultiYearReport) {
  return (
    annualReports?.find((annualReport) => annualReport.charts.flows.assetCode !== null)?.charts
      .flows.assetCode ??
    report.years.find((year) => year.flows.assetCode !== null)?.flows.assetCode ??
    null
  );
}

/** The monthly series of the detailed range; the first year starts at its first month with data. */
export function flowEntries(annualReports: AnnualReport[] | undefined) {
  return annualReports?.flatMap((annualReport, index) =>
    index === 0
      ? fromFirstDataMonth(annualReport.charts.flows.months, firstDataMonth(annualReport.rows))
      : annualReport.charts.flows.months,
  );
}

/** The flows to draw and list: the months of the detailed range, else one entry per year. */
export function multiYearFlows({ annualReports, byYear, report }: MultiYearFlowsProps) {
  const months = byYear ? undefined : flowEntries(annualReports);
  const assetCode = flowAssetCode(annualReports, report);
  const entries: (FlowEntry & { assetCode: string | null })[] = months
    ? months.map((month) => ({ ...flowEntry(month), assetCode }))
    : report.years.map(({ flows, year }) => ({ ...flows, key: String(year) }));

  return { entries, monthly: months !== undefined };
}
