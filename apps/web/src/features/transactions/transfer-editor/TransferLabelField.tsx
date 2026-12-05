import type { Account, TransferLabelSuggestion } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { LabelSuggestionField } from '@/features/transactions/label-suggestions/LabelSuggestionField';

interface TransferLabelFieldProps {
  accounts: Account[];
  appliedOn: string | null;
  disabled: boolean;
  invalid: boolean;
  errorId: string;
  onApply: (suggestion: TransferLabelSuggestion) => void;
  onChange: (label: string) => void;
  value: string;
}

/** The label of a new transfer, offering the previous ones as it is typed. */
export function TransferLabelField({
  accounts,
  appliedOn,
  disabled,
  invalid,
  errorId,
  onApply,
  onChange,
  value,
}: TransferLabelFieldProps) {
  const { t } = useTranslation();

  return (
    <LabelSuggestionField
      accounts={accounts}
      appliedOn={appliedOn}
      error={
        invalid ? <small id={errorId}>{t('transactions.transfer.validation.label')}</small> : null
      }
      kind="TRANSFER"
      label={t('transactions.transfer.fields.label')}
      onApply={onApply}
      onType={onChange}
      value={value}
    >
      {(combobox) => (
        <input
          {...combobox}
          aria-describedby={invalid ? errorId : undefined}
          aria-invalid={invalid ? true : undefined}
          disabled={disabled}
        />
      )}
    </LabelSuggestionField>
  );
}
