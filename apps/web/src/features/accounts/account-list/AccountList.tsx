import type { Account, AccountOverviewRow } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { AccountValuationCell } from '@/features/accounts/account-valuation-cell/AccountValuationCell';
import { useProductOptions } from '@/features/accounts/account-wizard/useProductOptions';
import { useTemplateOptions } from '@/features/accounts/account-wizard/useTemplateOptions';
import { MoveButtons } from '@/components/ui/move-buttons/MoveButtons';
import { useMoveFocus, type MoveDirection } from '@/hooks/use-move-focus';
import { AccountRowMenu } from './account-row-menu/AccountRowMenu';
import { depositCeilingOf } from '@/lib/depositCeiling';
import { AccountNameCell } from '@/features/accounts/account-list/account-name-cell/AccountNameCell';
import styles from './AccountList.module.css';

interface AccountListProps {
  /** Null while the rows are being read: the table then mirrors its final markup with blocks. */
  accounts: AccountOverviewRow[] | null;
  /** The asset of the group total: a row in another asset says so. */
  groupAssetCode?: string | null;
  /** More rows exist beyond the ones listed, so the last listed row cannot know its successor. */
  hasMore?: boolean;
  label: string;
  moveDisabled?: boolean;
  /** Drawn inside a card that already frames it: no plate of its own. */
  bare?: boolean;
  /** Shows the move controls; they stay out of the way until the owner asks to reorder. */
  reordering?: boolean;
  onArchive: (account: Account) => void;
  /** Places the account before `beforeAccountId`, or last when it is null. */
  onMove: (account: AccountOverviewRow, beforeAccountId: string | null) => void;
  onEdit: (account: Account) => void;
  onReconcile: (account: Account) => void;
  onRecordBalance: (account: Account) => void;
  onRules: (account: Account) => void;
}

const SKELETON_ROWS = 3;

export function AccountList({
  accounts,
  groupAssetCode = null,
  hasMore = false,
  bare = false,
  label,
  moveDisabled = false,
  reordering = false,
  onArchive,
  onEdit,
  onMove,
  onReconcile,
  onRecordBalance,
  onRules,
}: AccountListProps) {
  const pinned = reordering ? undefined : '';
  const { t } = useTranslation();
  const asOf = accounts?.find((account) => account.valuation.requestedOn)?.valuation.requestedOn;
  const products = useProductOptions(asOf ?? '');
  const models = useTemplateOptions();
  const order = accounts?.map((account) => account.id).join('|') ?? '';
  const focus = useMoveFocus(order, moveDisabled);

  function productName(account: Account): string {
    return (
      models.items.find((model) => model.id === account.productModelId)?.name ??
      products.items.find((product) => product.code === account.productCode)?.displayName ??
      t(`accounts.kinds.${account.kind}`)
    );
  }

  function move(
    account: AccountOverviewRow,
    direction: MoveDirection,
    beforeAccountId: string | null,
  ) {
    focus.remember(account.id, direction);
    onMove(account, beforeAccountId);
  }

  return (
    <div className={bare ? `${styles.panel} ${styles.bare}` : `card ${styles.panel}`}>
      <div className={styles.tableScroll}>
        <table className={reordering ? styles.reordering : undefined}>
          <caption className="sr-only">{label}</caption>
          <colgroup>
            <col />
            <col className={styles.balanceColumn} />
            <col className={styles.actionsColumn} />
          </colgroup>
          <thead className={bare ? styles.hiddenHead : undefined}>
            <tr>
              <th scope="col">{t('accounts.fields.label')}</th>
              <th scope="col">{t('accounts.fields.balance')}</th>
              <th scope="col">
                <span className="sr-only">{t('accounts.list.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody aria-hidden={accounts === null ? 'true' : undefined}>
            {accounts === null
              ? Array.from({ length: SKELETON_ROWS }, (_, row) => (
                  <tr key={row}>
                    <th data-label={t('accounts.fields.label')} scope="row">
                      <AccountNameCell account={null} />
                    </th>
                    <td data-label={t('accounts.fields.balance')}>
                      <AccountValuationCell provenance={false} valuation={null} />
                    </td>
                    <td data-actions={pinned} data-label={t('accounts.list.actions')}>
                      <div className={styles.rowActions}>
                        <SkeletonBlock />
                      </div>
                    </td>
                  </tr>
                ))
              : accounts.map((account, index) => {
                  const last = index === accounts.length - 1;
                  // A section can list several primary groups; an account only moves inside its own.
                  const previous = accounts[index - 1];
                  const next = accounts[index + 1];
                  const after = accounts[index + 2];
                  const sameGroup = (other: AccountOverviewRow | undefined) =>
                    other !== undefined && other.primaryGroupId === account.primaryGroupId;
                  const canMoveUp = sameGroup(previous);
                  const canMoveDown =
                    !last && sameGroup(next) && !(hasMore && index === accounts.length - 2);
                  const identity = [
                    account.institution,
                    productName(account),
                    account.maskedIdentifier && `••${account.maskedIdentifier}`,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <tr key={account.id}>
                      <th data-label={t('accounts.fields.label')} scope="row">
                        <AccountNameCell
                          account={account}
                          assetWarning={
                            groupAssetCode !== null && account.assetCode !== groupAssetCode
                              ? t('accounts.overview.assetWarning', { asset: account.assetCode })
                              : null
                          }
                          identity={identity}
                        />
                      </th>
                      <td data-label={t('accounts.fields.balance')}>
                        <AccountValuationCell
                          ceiling={
                            asOf === undefined
                              ? null
                              : depositCeilingOf(account, products.items, models.items)
                          }
                          provenance={false}
                          startingBalanceHint={account.valuationMode === 'TRANSACTIONS'}
                          valuation={account.valuation}
                        />
                      </td>
                      <td data-actions={pinned} data-label={t('accounts.list.actions')}>
                        <div className={styles.rowActions}>
                          {reordering ? (
                            <MoveButtons
                              canMoveDown={canMoveDown}
                              canMoveUp={canMoveUp}
                              disabled={moveDisabled}
                              downLabel={t('accounts.overview.moveDown', { label: account.label })}
                              downRef={focus.buttonRef(account.id, 'down')}
                              onMoveDown={() =>
                                move(account, 'down', sameGroup(after) ? after!.id : null)
                              }
                              onMoveUp={() => move(account, 'up', previous!.id)}
                              upLabel={t('accounts.overview.moveUp', { label: account.label })}
                              upRef={focus.buttonRef(account.id, 'up')}
                            />
                          ) : null}
                          <AccountRowMenu
                            account={account}
                            onArchive={onArchive}
                            onEdit={onEdit}
                            onReconcile={onReconcile}
                            onRecordBalance={onRecordBalance}
                            onRules={onRules}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
