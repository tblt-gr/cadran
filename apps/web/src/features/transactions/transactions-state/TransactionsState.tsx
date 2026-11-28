import { QueryState } from '@/components/ui/query-state/QueryState';
import { useTranslation } from 'react-i18next';

type TransactionsStateKind =
  'error' | 'unauthorized' | 'empty' | 'queueEmpty' | 'impossible' | 'filteredEmpty';

interface TransactionsStateProps {
  /** Hides the empty state's create action where creation is not available (a closed or archived account). */
  canCreate?: boolean;
  kind: TransactionsStateKind;
  onCreate: () => void;
  onResetFilters?: () => void;
  onRetry: () => void;
}

export function TransactionsState({
  canCreate = true,
  kind,
  onCreate,
  onResetFilters,
  onRetry,
}: TransactionsStateProps) {
  const { t } = useTranslation();

  if (kind === 'empty') {
    return (
      <QueryState
        kind="empty"
        title={t('transactions.empty.title')}
        description={t('transactions.empty.description')}
        action={
          canCreate ? (
            <button className="primary-action" onClick={onCreate} type="button">
              {t('transactions.addFirst')}
            </button>
          ) : null
        }
      />
    );
  }

  if (kind === 'queueEmpty') {
    return (
      <QueryState
        kind="empty"
        title={t('transactions.queue.emptyTitle')}
        description={t('transactions.queue.emptyDescription')}
      />
    );
  }

  if (kind === 'impossible' || kind === 'filteredEmpty') {
    return (
      <QueryState
        kind="empty"
        title={t(
          kind === 'filteredEmpty'
            ? 'transactions.filteredEmpty.title'
            : 'transactions.impossible.title',
        )}
        description={t(
          kind === 'filteredEmpty'
            ? 'transactions.filteredEmpty.description'
            : 'transactions.impossible.description',
        )}
        action={
          onResetFilters ? (
            <button className="secondary-action" onClick={onResetFilters} type="button">
              {t('transactions.filters.resetAll')}
            </button>
          ) : null
        }
      />
    );
  }

  const unauthorized = kind === 'unauthorized';

  return (
    <QueryState
      kind={kind}
      title={t(unauthorized ? 'transactions.unauthorized.title' : 'transactions.error.title')}
      description={t(
        unauthorized ? 'transactions.unauthorized.description' : 'transactions.error.description',
      )}
      onRetry={onRetry}
    />
  );
}
