import { groupColor } from '@/features/account-groups/group-color';
import { GroupMarker } from '@/features/account-groups/group-marker/GroupMarker';
import type { NetWorthAllocationEntry, NetWorthReason } from '@cadran/api-client';
import type { GroupingMode } from '@/features/account-groups/grouping-mode/groupingMode';
import { useTranslation } from 'react-i18next';
import { AllocationLegend as Legend } from '@/components/ui/charts/allocation-legend/AllocationLegend';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { NetWorthFigure } from '@/components/ui/net-worth-figure/NetWorthFigure';
import { formatSharePercent } from '@/lib/formatSharePercent';
import { paintGroups } from '@/features/account-groups/group-color';
import { useChosenGroupColours } from '@/features/accounts/useChosenGroupColours';
import { allocationEntries } from '@/features/account-groups/grouping-mode/allocationEntries';
import styles from './AllocationPanel.module.css';

interface AllocationLegendProps {
  allocation: NetWorthAllocationEntry[];
  mode?: GroupingMode;
  reason: NetWorthReason | null;
}

/** Net-worth groups of the chosen mode as the shared legend: label, backend share, amount, bar. */
export function AllocationLegend({ allocation, mode = 'PARENT', reason }: AllocationLegendProps) {
  const { t } = useTranslation();
  const chosen = useChosenGroupColours();
  const entries = paintGroups(
    allocationEntries(allocation, mode, (amount) => amount.value),
    chosen,
  );

  return (
    <Legend
      items={entries.map((entry) => ({
        amount: <NetWorthFigure amount={entry.value} reason={reason} />,
        barPercent: entry.share.percentDisplay,
        key: entry.groupId,
        label: (
          <>
            <GroupMarker color={entry.color} />
            <span title={entry.path}>
              {entry.label}
              {entry.parentLabel === null ? null : (
                <>
                  {' '}
                  <span className={styles.parentLabel} aria-hidden="true">
                    ({entry.parentLabel})
                  </span>
                  <span className="sr-only">{`, ${entry.path}`}</span>
                </>
              )}
            </span>
          </>
        ),
        color: groupColor(entry.color),
        share:
          entry.share.percentDisplay === null ? (
            <EmptyValue label={t('states.notCalculable.label')} />
          ) : (
            formatSharePercent(entry.share.percentDisplay, { fractionDigits: 2 })
          ),
      }))}
      label={t('dashboard.allocation.title')}
    />
  );
}
