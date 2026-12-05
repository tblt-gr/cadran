import { SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { HoldingsView } from './HoldingsView';
import type { HoldingsViewMode } from './useHoldings';
import styles from './InvestmentsPage.module.css';

/** Mirrors the loaded positions element for element: the view itself, with no data. */
export function InvestmentsPageSkeleton({
  status,
  view = 'account',
}: {
  status: string;
  view?: HoldingsViewMode;
}) {
  return (
    <div aria-busy="true" className={styles.content} data-testid="investments-skeleton">
      <SkeletonStatus>{status}</SkeletonStatus>
      <HoldingsView holdings={null} onViewChange={() => undefined} view={view} />
    </div>
  );
}
