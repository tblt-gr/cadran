import { useTranslation } from 'react-i18next';
import { AllocationBar } from '@/components/ui/charts/allocation-legend/AllocationBar';
import { ColorDot } from '@/components/ui/color-dot/ColorDot';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { handleClientNavigation } from '@/hooks/use-client-navigation';
import { formatRatioPercentage, ratioToPercent } from '@/lib/formatRatioPercentage';
import type { FlowNodeModel } from './flowModel';
import {
  accentOf,
  formatFlowAmount,
  nodeHref,
  nodeValue,
  type FlowContext,
} from './flowPresentation';
import styles from './FlowList.module.css';

interface FlowListProps {
  context: FlowContext;
  /** Accessible name of the list. */
  label: string;
  /** Null while the month loads: the same list is drawn with blocks in place of its values. */
  nodes: readonly FlowNodeModel[] | null;
  onToggle: (id: string) => void;
}

const SKELETON_ROWS = 4;

/** The phone presentation: one row per node, children indented under their parent, no horizontal scroll. */
export function FlowList({ context, label: listLabel, nodes, onToggle }: FlowListProps) {
  const { t } = useTranslation();

  if (nodes === null) {
    return (
      <ul aria-label={listLabel} className={styles.list}>
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <li className={styles.row} key={index}>
            <span className={styles.name}>
              <span className={styles.label}>
                <SkeletonBlock className={styles.labelSkeleton} />
              </span>
            </span>
            <span className={styles.share}>
              <SkeletonBlock className={styles.shareSkeleton} />
            </span>
            <strong className={`money ${styles.amount}`}>
              <SkeletonBlock className={styles.amountSkeleton} />
            </strong>
            <AllocationBar percent={null} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul aria-label={listLabel} className={styles.list}>
      {nodes.map((entry) => {
        const href = nodeHref(entry, context);
        const amount = formatFlowAmount(entry.amount, context);
        const value = nodeValue(entry, context);
        const label = (
          <>
            <ColorDot color={accentOf(entry.node)} />
            {value === null ? null : <span className={styles.value}>{value}</span>}
            {entry.node.label}
          </>
        );

        return (
          <li className={styles.row} data-level={Math.max(entry.level - 1, 0)} key={entry.node.id}>
            <span className={styles.name}>
              {entry.hasChildren ? (
                <button
                  aria-expanded={entry.open}
                  aria-label={t(
                    entry.open ? 'budget.monthly.flow.collapse' : 'budget.monthly.flow.expand',
                    { label: entry.node.label },
                  )}
                  className={styles.toggle}
                  onClick={() => onToggle(entry.node.id)}
                  type="button"
                >
                  {entry.open ? '−' : '+'}
                </button>
              ) : null}
              {href === null ? (
                <span className={styles.label}>{label}</span>
              ) : (
                <a
                  aria-label={t('budget.monthly.expenseDonut.showTransactions', {
                    label: entry.node.label,
                  })}
                  className={styles.label}
                  href={href}
                  onClick={(event) => handleClientNavigation(event, href)}
                >
                  {label}
                </a>
              )}
            </span>
            <span className={styles.share}>
              {entry.share === null ? (
                <EmptyValue quiet label={t('states.notCalculable.label')} />
              ) : (
                formatRatioPercentage(entry.share, context.language)
              )}
            </span>
            <strong className={`money ${styles.amount}`} data-visual-mask>
              {amount ?? <EmptyValue label={t('states.notCalculable.label')} />}
            </strong>
            <AllocationBar percent={entry.share === null ? null : ratioToPercent(entry.share)} />
          </li>
        );
      })}
    </ul>
  );
}
