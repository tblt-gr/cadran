import type { AccountGroup } from '@cadran/api-client';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { MoveButtons } from '@/components/ui/move-buttons/MoveButtons';
import type { useMoveFocus } from '@/hooks/use-move-focus';
import { ColorDot } from '@/components/ui/color-dot/ColorDot';
import { groupDotColour } from '@/features/account-groups/group-color';
import type { TreeNode } from '@/lib/tree/buildTree';
import { GroupTreeActions } from './GroupTreeActions';
import tree from '@/components/ui/tree-list/TreeList.module.css';
import styles from './GroupTree.module.css';

interface GroupTreeNodeProps {
  /** The groups whose colour the owner chose, by id: any other shows the default dot. */
  chosen: ReadonlyMap<string, string>;
  node: TreeNode<AccountGroup>;
  buttonRef: ReturnType<typeof useMoveFocus>['buttonRef'];
  onArchive: (group: AccountGroup) => void;
  onEdit: (group: AccountGroup) => void;
  moveDisabled: boolean;
  onMove: (
    group: AccountGroup,
    direction: 'up' | 'down',
    beforeGroupId: string | null,
    siblingIds: string[],
  ) => void;
  reordering: boolean;
  /** The nodes sharing this node's parent, in saved order. */
  siblings: TreeNode<AccountGroup>[];
}

export function GroupTreeNode({
  chosen,
  node,
  buttonRef,
  moveDisabled,
  onArchive,
  onEdit,
  onMove,
  reordering,
  siblings,
}: GroupTreeNodeProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const childrenId = useId();
  const { item: group, children } = node;
  const archived = group.archivedAt !== null;
  // Archived siblings stay hidden from the order the server compares and keep their place.
  const active = siblings.map((sibling) => sibling.item).filter((item) => item.archivedAt === null);
  const index = active.findIndex((item) => item.id === group.id);
  const siblingIds = active.map((item) => item.id);

  return (
    <li className={tree.node}>
      <div className={tree.row} data-archived={archived} data-marker>
        {children.length > 0 ? (
          <button
            aria-controls={childrenId}
            aria-expanded={expanded}
            aria-label={t(expanded ? 'accountGroups.tree.collapse' : 'accountGroups.tree.expand', {
              count: children.length,
              label: group.label,
            })}
            className={`icon-ghost ${tree.toggle}`}
            data-expanded={expanded}
            onClick={() => setExpanded((current) => !current)}
            type="button"
          >
            <Icon name="chevron-right" size={16} />
          </button>
        ) : (
          <span aria-hidden="true" className={tree.toggleSpacer} />
        )}
        <div className={tree.summary}>
          <p className={styles.identity}>
            <ColorDot color={groupDotColour(group.id, chosen)} />
            <span>{group.label}</span>
          </p>
          <p className={tree.meta}>
            <span className="sr-only">{t('accountGroups.tree.level', { depth: group.depth })}</span>
            {children.length > 0 ? (
              <span>{t('accountGroups.tree.childCount', { count: children.length })}</span>
            ) : null}
            {archived ? <span>{t('accountGroups.list.archived')}</span> : null}
          </p>
        </div>
        {reordering && !archived ? (
          <MoveButtons
            canMoveDown={index >= 0 && index < active.length - 1}
            canMoveUp={index > 0}
            disabled={moveDisabled}
            downLabel={t('accountGroups.reorder.moveDown', { label: group.label })}
            downRef={buttonRef(group.id, 'down')}
            onMoveDown={() => onMove(group, 'down', active[index + 2]?.id ?? null, siblingIds)}
            onMoveUp={() => onMove(group, 'up', active[index - 1]!.id, siblingIds)}
            upLabel={t('accountGroups.reorder.moveUp', { label: group.label })}
            upRef={buttonRef(group.id, 'up')}
          />
        ) : null}
        <GroupTreeActions group={group} onArchive={onArchive} onEdit={onEdit} />
      </div>
      {children.length > 0 ? (
        <ul className={tree.branch} hidden={!expanded} id={childrenId}>
          {expanded
            ? children.map((child) => (
                <GroupTreeNode
                  buttonRef={buttonRef}
                  chosen={chosen}
                  key={child.item.id}
                  moveDisabled={moveDisabled}
                  node={child}
                  onArchive={onArchive}
                  onEdit={onEdit}
                  onMove={onMove}
                  reordering={reordering}
                  siblings={children}
                />
              ))
            : null}
        </ul>
      ) : null}
    </li>
  );
}
