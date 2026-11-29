import type { AnnualNetWorthSeries } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { AnnualCellValue } from './AnnualCellValue';
import { FLOW_SERIES_IDS, type FlowCells } from './chartGeometry';
import { netWorthPoints } from './netWorthPoints';
import styles from './AnnualCharts.module.css';
import { monthName, shortMonthYearLabel } from '@/lib/monthLabel';

export interface FlowsTableRow {
  assetCode: string | null;
  cells: FlowCells;
  key: string;
  label: string;
}

/** The exact figures behind a flow chart, one row per month or per year. */
export function FlowsDataTable({ header, rows }: { header: string; rows: FlowsTableRow[] }) {
  const { t } = useTranslation();

  return (
    <table className={styles.data}>
      <thead>
        <tr>
          <th scope="col">{header}</th>
          {FLOW_SERIES_IDS.map((id) => (
            <th key={id} scope="col">
              {t(`reports.annual.indicators.${id}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope="row">{row.label}</th>
            {FLOW_SERIES_IDS.map((id) => (
              <td key={id}>
                <AnnualCellValue
                  assetCode={row.assetCode}
                  kind="FLOW"
                  quiet={false}
                  reason={row.cells[id].reason}
                  value={row.cells[id].value}
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function NetWorthDataTable({ netWorth }: { netWorth: AnnualNetWorthSeries }) {
  const { t, i18n } = useTranslation();

  return (
    <table className={styles.data}>
      <thead>
        <tr>
          <th scope="col">{t('reports.annual.month')}</th>
          <th scope="col">{t('reports.annual.indicators.endNetWorth')}</th>
        </tr>
      </thead>
      <tbody>
        {netWorthPoints(netWorth).map(({ isOpening, point }) => (
          <tr key={point.month}>
            <th scope="row">
              {isOpening
                ? shortMonthYearLabel(point.month, i18n.language)
                : monthName(point.month, i18n.language)}
            </th>
            <td>
              <AnnualCellValue
                assetCode={netWorth.assetCode}
                kind="STOCK"
                reason={point.value.reason}
                value={point.value.value}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
