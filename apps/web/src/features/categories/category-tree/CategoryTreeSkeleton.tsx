import { SkeletonBlock, SkeletonStatus } from '@/components/ui/skeleton/Skeleton';
import { useTranslation } from 'react-i18next';
import tree from '@/components/ui/tree-list/TreeList.module.css';
import styles from './CategoryTree.module.css';

const ROWS = 6;

/** Mirrors CategoryTree and CategoryTreeNode element for element: only the row values are pending. */
export function CategoryTreeSkeleton({ status }: { status: string }) {
  const { t } = useTranslation();

  return (
    <div aria-busy="true" className={styles.skeletonContents} data-testid="category-page-skeleton">
      <SkeletonStatus>{status}</SkeletonStatus>
      <ul aria-label={t('categories.list.caption')} className={`${tree.tree} ${tree.branch}`}>
        {Array.from({ length: ROWS }, (_, row) => (
          <li className={tree.node} key={row}>
            <div className={tree.row}>
              <span aria-hidden="true" className={tree.toggleSpacer} />
              <div className={tree.summary}>
                <SkeletonBlock className={styles.skeletonIdentity} />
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
