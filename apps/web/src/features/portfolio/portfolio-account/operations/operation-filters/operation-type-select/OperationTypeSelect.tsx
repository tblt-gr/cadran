import type { PortfolioOperationType } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { MultiSelect } from '@/components/ui/multi-select/MultiSelect';
import {
  operationTypeLabel,
  operationTypes,
  allowedOperationTypes,
} from '@/features/portfolio/portfolio-account/operations/operation-type-label';

export function OperationTypeSelect({
  onChange,
  accountKind,
  value,
}: {
  accountKind?: string;
  onChange: (types: PortfolioOperationType[]) => void;
  value: readonly PortfolioOperationType[];
}) {
  const { t } = useTranslation();
  return (
    <MultiSelect
      label={t('portfolio.account.operationTypes')}
      emptyLabel={t('portfolio.account.operationTypesAll')}
      countLabel={(count) => t('portfolio.account.operationTypesCount', { count })}
      value={value}
      onChange={onChange}
      options={(accountKind ? allowedOperationTypes(accountKind) : operationTypes).map((type) => ({
        value: type,
        label: operationTypeLabel(t, type),
      }))}
    />
  );
}
