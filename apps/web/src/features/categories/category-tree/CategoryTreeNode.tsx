import type { Category } from '@cadran/api-client';
import type { CategoryDialogOperation } from '@/features/categories/category-lifecycle/CategoryLifecycleDialog';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { sortAxes } from '@/features/categories/category-axes';
import { CategoryLabel } from '@/features/categories/category-label/CategoryLabel';
import { CategoryRedirection } from './category-redirection/CategoryRedirection';
import type { TreeNode } from '@/lib/tree/buildTree';
import { CategoryTreeActions } from './CategoryTreeActions';
import tree from '@/components/ui/tree-list/TreeList.module.css';

interface CategoryTreeNodeProps {
  node: TreeNode<Category>;
  /** An orphan root names the parent that is not part of the list. */
  root?: boolean;
  onEdit: (category: Category) => void;
  onLifecycle: (category: Category, operation: CategoryDialogOperation) => void;
}

export function CategoryTreeNode({
  node,
  onEdit,
  onLifecycle,
  root = false,
}: CategoryTreeNodeProps) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const childrenId = useId();
  const { item: category, children } = node;
  const archived = category.archivedAt !== null;
  const axes = sortAxes(category.defaultAnalyticAxes)
    .map((axis) => t(`categories.axes.${axis}`))
    .join(', ');

  return (
    <li className={tree.node}>
      <div className={tree.row} data-archived={archived}>
        {children.length > 0 ? (
          <button
            aria-controls={childrenId}
            aria-expanded={expanded}
            aria-label={t(expanded ? 'categories.tree.collapse' : 'categories.tree.expand', {
              count: children.length,
              label: category.label,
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
          <CategoryLabel color={category.effectiveColor} icon={category.effectiveIcon}>
            {category.label}
          </CategoryLabel>
          <p className={tree.meta}>
            <span className="sr-only">{t('categories.tree.level', { depth: category.depth })}</span>
            {children.length > 0 ? (
              <span>{t('categories.tree.childCount', { count: children.length })}</span>
            ) : null}
            {axes !== '' ? <span>{axes}</span> : null}
            {archived ? <span>{t('categories.list.archived')}</span> : null}
            {root && category.parentId !== null ? (
              <span>
                {t('categories.tree.parentOf', {
                  parent: category.parentLabel ?? t('categories.list.unavailableParent'),
                })}
              </span>
            ) : null}
            {category.replacement ? (
              <CategoryRedirection replacement={category.replacement} />
            ) : null}
          </p>
        </div>
        <CategoryTreeActions category={category} onEdit={onEdit} onLifecycle={onLifecycle} />
      </div>
      {children.length > 0 ? (
        <ul className={tree.branch} hidden={!expanded} id={childrenId}>
          {expanded
            ? children.map((child) => (
                <CategoryTreeNode
                  key={child.item.id}
                  node={child}
                  onEdit={onEdit}
                  onLifecycle={onLifecycle}
                />
              ))
            : null}
        </ul>
      ) : null}
    </li>
  );
}
