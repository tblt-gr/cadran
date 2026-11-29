import { QueryState } from '@/components/ui/query-state/QueryState';
import type { CategorizationRule } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { CategorizationRuleRequestError } from '@/features/categories/rules/categorizationRuleError';
import type { useCategorizationRules } from '@/features/categories/rules/useCategorizationRules';
import { RuleList } from './RuleList';
import { IncrementalList } from '@/components/ui/incremental-list/IncrementalList';

interface RulesSectionProps {
  canEdit: boolean;
  onAddFirst: () => void;
  onArchive: (rule: CategorizationRule) => void;
  onEdit: (rule: CategorizationRule) => void;
  onPreview: (rule: CategorizationRule) => void;
  onToggle: (rule: CategorizationRule) => void;
  rules: ReturnType<typeof useCategorizationRules>;
}

/**
 * The rule list's own lifecycle: loading, refused, empty, or the table with
 * its pagination. Kept apart from the account-scope notice above it, which
 * answers a different question (can a rule be edited at all).
 */
export function RulesSection({
  canEdit,
  onAddFirst,
  onArchive,
  onEdit,
  onPreview,
  onToggle,
  rules,
}: RulesSectionProps) {
  const { t } = useTranslation();
  const unauthorized =
    rules.query.error instanceof CategorizationRuleRequestError &&
    rules.query.error.kind === 'unauthorized';

  if (rules.query.isError && !rules.query.data) {
    return (
      <QueryState
        kind={unauthorized ? 'unauthorized' : 'error'}
        title={t(
          unauthorized
            ? 'categorizationRules.unauthorized.title'
            : 'categorizationRules.error.title',
        )}
        description={t(
          unauthorized
            ? 'categorizationRules.unauthorized.description'
            : 'categorizationRules.error.description',
        )}
        onRetry={() => void rules.query.refetch()}
      />
    );
  }

  if (rules.list.length === 0) {
    return (
      <QueryState
        kind="empty"
        title={t('categorizationRules.empty.title')}
        description={t('categorizationRules.empty.description')}
        action={
          <button
            className="secondary-action"
            disabled={!canEdit}
            onClick={onAddFirst}
            type="button"
          >
            {t('categorizationRules.addFirst')}
          </button>
        }
      />
    );
  }

  return (
    <IncrementalList items={rules.list} query={rules.query}>
      {(visibleItems) => (
        <RuleList
          busy={rules.query.isFetching}
          canEdit={canEdit}
          onArchive={onArchive}
          onEdit={onEdit}
          onPreview={onPreview}
          onToggle={onToggle}
          rules={visibleItems}
        />
      )}
    </IncrementalList>
  );
}
