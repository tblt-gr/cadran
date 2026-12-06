import { useTranslation } from 'react-i18next';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { SkeletonChartArea, SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { useMediaQuery } from '@/hooks/use-media-query';
import { compareDecimals } from '@/lib/decimal';
import { FlowList } from './FlowList';
import type { FlowData, FlowModel } from './flowModel';
import { sankeyGeometry } from './flowDrawing';
import { describeLink, drawNodes, tipLink, type FlowContext } from './flowPresentation';
import { FlowSankey } from './FlowSankey';
import styles from './MonthlyFlowCard.module.css';

const PHONE = '(max-width: 47.999rem)';

interface FlowDiagramProps {
  chartTitle: string;
  context: FlowContext;
  /** Null while loading. */
  flow: FlowData | null;
  listLabel: string;
  /** Why no flow can be computed, null when it can. */
  mixedReason: string | null;
  model: FlowModel | null;
  onToggle: (id: string) => void;
  /** Announcement of the load, null when something else announces it. */
  status: string | null;
}

/** The body of a flow card: skeleton, not calculable, empty, then the Sankey or the phone list. */
export function FlowDiagram({
  chartTitle,
  context,
  flow,
  listLabel,
  mixedReason,
  model,
  onToggle,
  status,
}: FlowDiagramProps) {
  const { t } = useTranslation();
  const phone = useMediaQuery(PHONE);

  if (flow === null || model === null) {
    return (
      <>
        {status === null ? null : <SkeletonStatus>{status}</SkeletonStatus>}
        {phone ? (
          <FlowList context={context} label={listLabel} nodes={null} onToggle={onToggle} />
        ) : (
          <div className={styles.plotSkeleton}>
            <SkeletonChartArea />
          </div>
        )}
      </>
    );
  }
  if (mixedReason !== null) {
    return (
      <p className={styles.state} role="status">
        <EmptyValue label={t('states.notCalculable.label')} reason={mixedReason} />
      </p>
    );
  }
  if (flow.nodes.length === 0) {
    return (
      <p className={styles.state} role="status">
        {t('budget.monthly.recap.empty')}
      </p>
    );
  }
  if (phone) {
    return <FlowList context={context} label={listLabel} nodes={model.nodes} onToggle={onToggle} />;
  }

  const income = flow.total.income.value ?? '0';
  const expenses = flow.total.expenses.value ?? '0';
  const reference = compareDecimals(income, expenses) >= 0 ? income : expenses;
  const geometry = sankeyGeometry(
    model,
    drawNodes(model, context),
    compareDecimals(reference, '0') > 0 ? reference : '1',
    describeLink(flow, context),
    tipLink(flow, model, context),
  );
  const perColumn = new Map<number, number>();
  for (const entry of model.nodes) {
    perColumn.set(entry.node.columnIndex, (perColumn.get(entry.node.columnIndex) ?? 0) + 1);
  }

  // The sources sit in the first column, the destination accounts of the savings in the last one.
  const columns = Math.max(...perColumn.keys()) - Math.min(...perColumn.keys()) + 1;

  return (
    <FlowSankey
      columns={columns}
      links={geometry.links}
      nodes={geometry.nodes}
      onToggle={onToggle}
      rows={Math.max(...perColumn.values())}
      showTransactions={(label) => t('budget.monthly.expenseDonut.showTransactions', { label })}
      title={chartTitle}
    />
  );
}
