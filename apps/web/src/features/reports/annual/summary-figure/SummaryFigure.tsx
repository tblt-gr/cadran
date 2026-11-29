import type { AnnualReport, GoalEvaluation } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { InfoButton } from '@/components/ui/info-button/InfoButton';
import { GoalMark, GoalMarkedValue } from '@/features/goals/goal-mark/GoalMark';
import { AnnualCellValue } from '@/features/reports/annual/AnnualCellValue';
import type {
  SummaryFigure as Figure,
  SummaryRowId,
} from '@/features/reports/annual/annualColumns';
import { useAnnualColumnLabel } from '@/features/reports/annual/columnLabel';
import { monthName } from '@/lib/monthLabel';
import styles from './SummaryFigure.module.css';

interface SummaryFigureProps {
  column: AnnualReport['columns'][number];
  figure: Figure;
  marks: readonly GoalEvaluation[];
  onExplain: (columnId: string) => void;
  /** The period the goal marks belong to. */
  period: string;
  rowId: SummaryRowId;
  /** Names the year of an extreme month, for a period that spans several years. */
  showYear?: boolean;
}

/** One summary figure of a column: the total can be explained, an extremum names its month. */
export function SummaryFigure({
  column,
  figure,
  marks,
  onExplain,
  period,
  rowId,
  showYear = false,
}: SummaryFigureProps) {
  const { t, i18n } = useTranslation();
  const labelOf = useAnnualColumnLabel();

  return (
    <>
      <GoalMarkedValue items={marks}>
        <AnnualCellValue
          assetCode={column.assetCode}
          kind={column.kind}
          reason={figure.reason}
          value={figure.value}
        />
      </GoalMarkedValue>
      {figure.month ? (
        <small>
          {' '}
          ({monthName(figure.month, i18n.language)}
          {showYear ? ` ${figure.month.slice(0, 4)}` : ''})
        </small>
      ) : null}
      {/* A goal's `i` replaces the calculation one on a marked total. */}
      {rowId === 'total' && figure.value !== null && marks.length === 0 ? (
        <InfoButton
          aria-haspopup="dialog"
          className={styles.explain}
          label={t('reports.annual.explainColumn', { column: labelOf(column) })}
          onClick={() => onExplain(column.id)}
        />
      ) : null}
      <GoalMark items={marks} period={period} />
    </>
  );
}
