import type { AccountGroup } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { useMoveFocus, type MoveDirection } from '@/hooks/use-move-focus';
import { buildTree } from '@/lib/tree/buildTree';
import { chosenGroupColors } from '@/features/account-groups/group-color';
import { GroupTreeNode } from './GroupTreeNode';
import tree from '@/components/ui/tree-list/TreeList.module.css';

interface GroupTreeProps {
  groups: AccountGroup[];
  moveDisabled?: boolean;
  /** Shows the move controls; they stay out of the way until the owner asks to reorder. */
  reordering?: boolean;
  onArchive: (group: AccountGroup) => void;
  onEdit: (group: AccountGroup) => void;
  /** Places the group before `beforeGroupId`, or last when null, among the displayed active siblings. */
  onMove?: (group: AccountGroup, beforeGroupId: string | null, siblingIds: string[]) => void;
}

export function GroupTree({
  groups,
  moveDisabled = false,
  reordering = false,
  onArchive,
  onEdit,
  onMove = () => undefined,
}: GroupTreeProps) {
  const { t } = useTranslation();
  const order = groups.map((group) => group.id).join('|');
  const focus = useMoveFocus(order, moveDisabled);

  function move(
    group: AccountGroup,
    direction: MoveDirection,
    beforeGroupId: string | null,
    siblingIds: string[],
  ) {
    focus.remember(group.id, direction);
    onMove(group, beforeGroupId, siblingIds);
  }

  const roots = buildTree(groups);
  const chosen = chosenGroupColors(new Map(groups.map((group) => [group.id, group])));

  return (
    <ul aria-label={t('accountGroups.list.caption')} className={`${tree.tree} ${tree.branch}`}>
      {roots.map((node) => (
        <GroupTreeNode
          buttonRef={focus.buttonRef}
          chosen={chosen}
          key={node.item.id}
          moveDisabled={moveDisabled}
          node={node}
          onArchive={onArchive}
          onEdit={onEdit}
          onMove={move}
          reordering={reordering}
          siblings={roots}
        />
      ))}
    </ul>
  );
}
