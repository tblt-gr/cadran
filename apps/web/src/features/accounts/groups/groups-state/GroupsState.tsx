import { QueryState } from '@/components/ui/query-state/QueryState';
import { useTranslation } from 'react-i18next';

interface GroupsStateProps {
  includeArchived: boolean;
  kind: 'error' | 'unauthorized' | 'empty';
  onCreate: () => void;
  onRetry: () => void;
}

export function GroupsState({ includeArchived, kind, onCreate, onRetry }: GroupsStateProps) {
  const { t } = useTranslation();

  if (kind === 'error' || kind === 'unauthorized') {
    return (
      <QueryState
        kind={kind}
        title={t(
          kind === 'unauthorized'
            ? 'accountGroups.unauthorized.title'
            : 'accountGroups.error.title',
        )}
        description={t(
          kind === 'unauthorized'
            ? 'accountGroups.unauthorized.description'
            : 'accountGroups.error.description',
        )}
        onRetry={onRetry}
      />
    );
  }

  return (
    <QueryState
      kind="empty"
      title={t(includeArchived ? 'accountGroups.emptyArchived.title' : 'accountGroups.empty.title')}
      description={t(
        includeArchived
          ? 'accountGroups.emptyArchived.description'
          : 'accountGroups.empty.description',
      )}
      action={
        !includeArchived ? (
          <button className="primary-action" onClick={onCreate} type="button">
            {t('accountGroups.addFirst')}
          </button>
        ) : null
      }
    />
  );
}
