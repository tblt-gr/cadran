import { QueryState } from '@/components/ui/query-state/QueryState';
import { useTranslation } from 'react-i18next';

type AccountsStateKind = 'error' | 'unauthorized' | 'empty';

interface AccountsStateProps {
  kind: AccountsStateKind;
  onCreate: () => void;
  onRetry: () => void;
}

/**
 * The states the accounts list can be in besides showing rows or its skeleton:
 * unreadable, no longer authenticated, or empty. Each one names what happened
 * and offers the single action that resolves it.
 */
export function AccountsState({ kind, onCreate, onRetry }: AccountsStateProps) {
  const { t } = useTranslation();

  if (kind === 'empty') {
    return (
      <QueryState
        kind="empty"
        title={t('accounts.empty.title')}
        description={t('accounts.empty.description')}
        action={
          <button className="primary-action" onClick={onCreate} type="button">
            {t('accounts.addFirst')}
          </button>
        }
      />
    );
  }

  const unauthorized = kind === 'unauthorized';

  return (
    <QueryState
      kind={kind}
      title={t(unauthorized ? 'accounts.unauthorized.title' : 'accounts.error.title')}
      description={t(
        unauthorized ? 'accounts.unauthorized.description' : 'accounts.error.description',
      )}
      onRetry={onRetry}
    />
  );
}
