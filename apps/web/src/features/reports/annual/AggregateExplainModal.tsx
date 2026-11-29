import { useTranslation } from 'react-i18next';
import { Modal } from '@/components/ui/modal/Modal';
import type { AnnualColumn } from '@cadran/api-client';
import { useMetricPolicyLabel } from '@/features/metric-policy/useMetricPolicyLabel';
import { AggregateExplainSkeleton } from './AggregateExplainSkeleton';
import { AnnualCellValue } from './AnnualCellValue';
import { ColumnDefinitionFacts } from './ColumnDefinitionFacts';
import { ColumnPeriodFacts } from './ColumnPeriodFacts';
import { useAnnualColumnExplanation } from './useAnnualReport';
import styles from './AggregateExplainModal.module.css';
import { monthName } from '@/lib/monthLabel';

interface AggregateExplainModalProps {
  close: () => void;
  column: AnnualColumn;
  columnLabel: string;
  year: number;
}

export function AggregateExplainModal({
  close,
  column,
  columnLabel,
  year,
}: AggregateExplainModalProps) {
  const { t, i18n } = useTranslation();
  const policyLabelOf = useMetricPolicyLabel();
  const explanation = useAnnualColumnExplanation(year, column.id);

  return (
    <Modal close={close} intent="detail" title={columnLabel}>
      {explanation.isPending ? (
        <AggregateExplainSkeleton column={column} year={year} />
      ) : explanation.isError ? (
        <div role="alert">
          <p>{t('reports.explanationError')}</p>
          <button
            className="secondary-action"
            onClick={() => void explanation.refetch()}
            type="button"
          >
            {t('reports.retry')}
          </button>
        </div>
      ) : (
        <div className={styles.body}>
          <table className={styles.months}>
            <caption>{t('reports.annual.explainMonths')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('reports.annual.month')}</th>
                <th scope="col">{t('reports.value')}</th>
                <th scope="col">{t('reports.annual.counted')}</th>
              </tr>
            </thead>
            <tbody>
              {explanation.data.months.map((month) => (
                <tr key={month.month}>
                  <th scope="row">{monthName(month.month, i18n.language)}</th>
                  <td>
                    <AnnualCellValue
                      assetCode={column.assetCode}
                      kind={explanation.data.kind}
                      reason={month.reason}
                      value={month.value}
                    />
                  </td>
                  <td>
                    {month.counted
                      ? t('reports.annual.countedYes')
                      : t('reports.annual.excludedBecause', {
                          reason: t(`reports.annual.exclusions.${month.exclusionReason ?? ''}`, {
                            defaultValue: month.exclusionReason ?? '',
                          }),
                        })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl className={styles.facts}>
            <ColumnDefinitionFacts column={column} />
            <ColumnPeriodFacts year={year} />
            <dt>{t('reports.quality')}</dt>
            <dd>
              {t(`reports.qualityValues.${explanation.data.aggregate.quality}`, {
                defaultValue: explanation.data.aggregate.quality,
              })}
            </dd>
            <dt>{t('reports.annual.policy')}</dt>
            <dd>
              {explanation.data.policy.state === 'MIXED'
                ? t('reports.annual.mixedPolicy', {
                    versions: explanation.data.policy.versions.join(', '),
                  })
                : `${policyLabelOf(explanation.data.policy) ?? ''} (v${explanation.data.policy.version ?? ''})`}
            </dd>
            {explanation.data.aggregate.periodEnd ? (
              <>
                <dt>{t('reports.annual.periodEnd')}</dt>
                <dd>
                  <AnnualCellValue
                    assetCode={column.assetCode}
                    kind={explanation.data.kind}
                    reason={null}
                    value={explanation.data.aggregate.periodEnd.value}
                  />
                </dd>
              </>
            ) : null}
          </dl>
        </div>
      )}
    </Modal>
  );
}
