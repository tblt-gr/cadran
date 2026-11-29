import { QueryState } from '@/components/ui/query-state/QueryState';
import { useTranslation } from 'react-i18next';

type ProductModelsStateKind = 'error' | 'unauthorized' | 'empty';

interface ProductModelsStateProps {
  kind: ProductModelsStateKind;
  onCreate: () => void;
  onRetry: () => void;
}

/**
 * The states the list can be in besides showing rows or its skeleton:
 * unreadable, no longer authenticated, or empty. Each names what happened and
 * offers the one action that resolves it.
 */
export function ProductModelsState({ kind, onCreate, onRetry }: ProductModelsStateProps) {
  const { t } = useTranslation();

  if (kind === 'empty') {
    return (
      <QueryState
        kind="empty"
        title={t('productModels.empty.title')}
        description={t('productModels.empty.description')}
        action={
          <button className="secondary-action" onClick={onCreate} type="button">
            {t('productModels.addFirst')}
          </button>
        }
      />
    );
  }

  const unauthorized = kind === 'unauthorized';

  return (
    <QueryState
      kind={kind}
      title={t(unauthorized ? 'productModels.unauthorized.title' : 'productModels.error.title')}
      description={t(
        unauthorized ? 'productModels.unauthorized.description' : 'productModels.error.description',
      )}
      onRetry={onRetry}
    />
  );
}
