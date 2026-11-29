import type { AnnualReport, GoalEvaluation } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { GoalMark, GoalMarkedValue } from '@/features/goals/goal-mark/GoalMark';
import { AnnualCellValue } from '@/features/reports/annual/AnnualCellValue';
import { annualCellHref } from '@/features/reports/annual/annualColumns';

interface MonthCellProps {
  cell: AnnualReport['rows'][number]['cells'][string] | undefined;
  column: AnnualReport['columns'][number];
  marks: readonly GoalEvaluation[];
  month: string;
  state: AnnualReport['rows'][number]['state'];
}

/** One column of one month: empty for a month without figures, else the value and its goal mark. */
export function MonthCell({ cell, column, marks, month, state }: MonthCellProps) {
  const { t } = useTranslation();

  if (state === 'FUTURE') return <EmptyValue quiet label={t('reports.annual.future')} />;
  if (state === 'NO_DATA') return <EmptyValue quiet label={t('reports.annual.noData')} />;

  return (
    <>
      <GoalMarkedValue items={marks}>
        <AnnualCellValue
          assetCode={column.assetCode}
          href={annualCellHref(column.id, month)}
          kind={column.kind}
          reason={cell?.reason ?? null}
          value={cell?.value ?? null}
        />
      </GoalMarkedValue>
      <GoalMark items={marks} period={month} />
    </>
  );
}
