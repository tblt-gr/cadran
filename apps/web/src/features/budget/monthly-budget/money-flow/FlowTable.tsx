import { useTranslation } from 'react-i18next';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { formatRatioPercentage } from '@/lib/formatRatioPercentage';
import { shareOfIncome, type FlowData } from './flowModel';
import { formatFlowAmount, type FlowContext } from './flowPresentation';
import styles from './FlowTable.module.css';

/** The table alternative, visually hidden: every link and every merged category, so no figure depends on the drawing. */
export function FlowTable({
  averaged = false,
  caption,
  context,
  flow,
}: {
  /** A monthly average: the amounts are averages and the sums behind them get their own column. */
  averaged?: boolean;
  caption: string;
  context: FlowContext;
  flow: FlowData | null;
}) {
  const { t } = useTranslation();
  const share = (amount: string) => {
    const ratio = shareOfIncome(amount, flow?.total.income.value ?? null);
    return ratio === null ? (
      <EmptyValue quiet label={t('states.notCalculable.label')} />
    ) : (
      formatRatioPercentage(ratio, context.language)
    );
  };
  const labels = new Map((flow?.nodes ?? []).map((node) => [node.id, node.label]));
  const othersLabel = (nodeId: string) => labels.get(nodeId) ?? nodeId;
  const amountLabel = t(averaged ? 'budget.monthly.flow.average' : 'budget.monthly.flow.amount');
  const periodLabel = t('budget.monthly.flow.periodAmount');
  const amounts = (amount: string, periodAmount: string | null | undefined) => (
    <>
      <td className="money" data-label={amountLabel} data-visual-mask>
        {formatFlowAmount(amount, context)}
      </td>
      {averaged ? (
        <td className="money" data-label={periodLabel} data-visual-mask>
          {formatFlowAmount(periodAmount ?? null, context)}
        </td>
      ) : null}
    </>
  );

  if (flow === null) return null;

  return (
    <div className="sr-only">
      <table className={styles.table}>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{t('budget.monthly.flow.source')}</th>
            <th scope="col">{t('budget.monthly.flow.target')}</th>
            <th scope="col">{amountLabel}</th>
            {averaged ? <th scope="col">{periodLabel}</th> : null}
            <th scope="col">{t('budget.monthly.flow.share')}</th>
          </tr>
        </thead>
        <tbody>
          {flow.links.map((link) => (
            <tr key={`${link.source}>${link.target}`}>
              <td data-label={t('budget.monthly.flow.source')}>{labels.get(link.source)}</td>
              <td data-label={t('budget.monthly.flow.target')}>{labels.get(link.target)}</td>
              {amounts(link.amount, link.periodAmount)}
              <td data-label={t('budget.monthly.flow.share')}>{share(link.amount)}</td>
            </tr>
          ))}
          {flow.mergedCategories.map((merged) => (
            <tr key={`${merged.nodeId}>${merged.categoryId}`}>
              <td data-label={t('budget.monthly.flow.source')}>{othersLabel(merged.nodeId)}</td>
              <td data-label={t('budget.monthly.flow.target')}>{merged.label}</td>
              {amounts(merged.amount, merged.periodAmount)}
              <td data-label={t('budget.monthly.flow.share')}>{share(merged.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
