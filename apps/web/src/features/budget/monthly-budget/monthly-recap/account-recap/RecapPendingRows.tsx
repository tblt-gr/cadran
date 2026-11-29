import { useTranslation } from 'react-i18next';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import styles from './AccountRecap.module.css';

const PENDING_ACCOUNTS = 3;

/** Mirrors RecapSectionRows and AccountRow element for element: one group of three accounts. */
export function RecapPendingRows({ folded }: { folded: boolean }) {
  const { t } = useTranslation();
  const labels = {
    account: t('budget.monthly.recap.accounts.account'),
    previous: t('budget.monthly.recap.accounts.previousShort'),
    current: t('budget.monthly.recap.accounts.currentShort'),
    share: t('budget.monthly.recap.accounts.share'),
  };
  const block = <SkeletonBlock className={styles.skeletonValue} />;

  return (
    <tbody aria-hidden="true">
      <tr className={styles.groupRow}>
        <th data-label={labels.account} scope="rowgroup">
          <SkeletonBlock className={styles.skeletonName} />
        </th>
        <td data-label={labels.previous}>{block}</td>
        <td data-label={labels.current}>{block}</td>
        <td className={styles.share} data-label={labels.share}>
          {block}
        </td>
      </tr>
      {Array.from({ length: PENDING_ACCOUNTS }, (_, index) => (
        <tr hidden={folded} key={index}>
          <th data-label={labels.account} scope="row">
            <a>
              <SkeletonBlock className={styles.skeletonName} />
            </a>
            <small className={styles.institution}>
              <SkeletonBlock className={styles.skeletonName} />
            </small>
          </th>
          <td data-label={labels.previous}>
            <span>{block}</span>
          </td>
          <td data-label={labels.current}>
            <span>{block}</span>
          </td>
          <td className={styles.share} data-label={labels.share}>
            {block}
          </td>
        </tr>
      ))}
    </tbody>
  );
}
