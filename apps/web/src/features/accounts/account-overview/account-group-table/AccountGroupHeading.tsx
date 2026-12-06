import type { AccountOverviewGroup } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { GroupCompositionButton } from '@/features/accounts/group-composition/GroupCompositionButton';
import { groupDotColour } from '@/features/account-groups/group-color';
import { useChosenGroupColours } from '@/features/accounts/useChosenGroupColours';
import { GroupMarker } from '@/features/account-groups/group-marker/GroupMarker';
import { ShareCell } from '@/features/account-groups/share-cell/ShareCell';
import { NetWorthFigure } from '@/components/ui/net-worth-figure/NetWorthFigure';
import styles from './AccountGroupHeading.module.css';

interface AccountGroupHeadingProps {
  /** Valuation date of the overview; enables the composition button. */
  asOf?: string;
  headingId: string;
  /** Null while the overview is being read: only the values are blocks. */
  group: AccountOverviewGroup | null;
  sole?: boolean;
}

/**
 * Name, exact total and share of eligible net worth of one table. In parent mode the total is a
 * roll-up of the subtree; in sub-group mode the name carries its parent and the total is direct.
 */
export function AccountGroupHeading({
  asOf,
  group,
  headingId,
  sole = false,
}: AccountGroupHeadingProps) {
  const { t } = useTranslation();
  const chosen = useChosenGroupColours();
  const name =
    group === null
      ? null
      : group.groupId === null
        ? t(sole ? 'accounts.overview.sole' : 'accounts.overview.ungrouped')
        : group.label;

  // A single account has nothing to compare, so no chart is offered.
  const composable =
    asOf !== undefined && group !== null && group.groupId !== null && group.memberCount > 1;

  return (
    <header className={styles.heading}>
      <div className={styles.identity}>
        <h2 className={styles.title} id={headingId}>
          <GroupMarker
            color={groupDotColour(group?.groupId, chosen)}
            pending={group === null}
            tile
          />
          <span>{name ?? <SkeletonBlock className={styles.nameSkeleton} />}</span>
          {group?.parentLabel ? (
            <>
              {' '}
              <small className={styles.parent}>({group.parentLabel})</small>
            </>
          ) : null}
        </h2>
        {composable ? (
          <GroupCompositionButton asOf={asOf} groupId={group.groupId!} label={group.label ?? ''} />
        ) : null}
      </div>
      <dl className={styles.figures}>
        <div>
          <dt>{t('accounts.overview.total')}</dt>
          <dd>
            {group === null ? (
              <SkeletonBlock className={styles.figureSkeleton} />
            ) : (
              <NetWorthFigure amount={group.total} reason={group.totalReason} />
            )}
          </dd>
        </div>
        <div>
          <dt>{t('accounts.fields.share')}</dt>
          <dd>
            {group === null ? (
              <SkeletonBlock className={styles.figureSkeleton} />
            ) : (
              <ShareCell share={group.share} />
            )}
          </dd>
        </div>
      </dl>
    </header>
  );
}
