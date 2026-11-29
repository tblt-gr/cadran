import { SkeletonBlock, SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { useTranslation } from 'react-i18next';
import tree from '@/components/ui/tree-list/TreeList.module.css';
import styles from './GroupTree.module.css';

const ROWS = 6;

/** Mirrors GroupTree and GroupTreeNode element for element: only the row values are pending. */
export function GroupTreeSkeleton({ status }: { status: string }) {
  const { t } = useTranslation();

  return (
    <div aria-busy="true" data-testid="account-groups-skeleton">
      <SkeletonStatus>{status}</SkeletonStatus>
      <ul aria-label={t('accountGroups.list.caption')} className={`${tree.tree} ${tree.branch}`}>
        {Array.from({ length: ROWS }, (_, row) => (
          <li className={tree.node} key={row}>
            <div className={tree.row}>
              <span aria-hidden="true" className={tree.toggleSpacer} />
              <div className={tree.summary}>
                <p className={styles.identity}>
                  <SkeletonBlock className={styles.skeletonLabel} />
                </p>
                <p className={tree.meta}>
                  <SkeletonBlock className={tree.skeletonMeta} />
                </p>
              </div>
              <SkeletonBlock className={tree.skeletonAction} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
