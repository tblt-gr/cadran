import type { Account, TransactionLabelSuggestion } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { LabelSuggestionField } from '@/features/transactions/label-suggestions/LabelSuggestionField';
import type {
  TransactionFormErrors,
  TransactionFormValues,
} from '@/features/transactions/transaction-form/transactionFormValues';
import styles from './TransactionLabelFields.module.css';

interface TransactionLabelFieldsProps {
  /** Prefix of the ids the error messages are described by. */
  errorId: string;
  errors: TransactionFormErrors;
  /** The bank label is kept as imported: only the display label is editable. */
  locked: boolean;
  showErrors: boolean;
  /** Offered on creation only: `null` edits a saved transaction. */
  suggestions?: {
    accounts: Account[];
    appliedOn: string | null;
    onApply: (suggestion: TransactionLabelSuggestion) => void;
  } | null;
  values: TransactionFormValues;
  onChange: <K extends keyof TransactionFormValues>(
    field: K,
    value: TransactionFormValues[K],
  ) => void;
}

export function TransactionLabelFields({
  errorId,
  errors,
  locked,
  showErrors,
  suggestions = null,
  values,
  onChange,
}: TransactionLabelFieldsProps) {
  const { t } = useTranslation();

  if (!locked && suggestions) {
    const invalid = showErrors && errors.rawLabel;

    return (
      <LabelSuggestionField
        {...suggestions}
        error={
          invalid ? (
            <small id={`${errorId}-rawLabel`}>{t('transactions.validation.rawLabel')}</small>
          ) : null
        }
        kind="TRANSACTION"
        label={t('transactions.fields.label')}
        onType={(value) => onChange('rawLabel', value)}
        value={values.rawLabel}
      >
        {(combobox) => (
          <input
            {...combobox}
            aria-describedby={invalid ? `${errorId}-rawLabel` : undefined}
            aria-invalid={invalid ? true : undefined}
            aria-label={t('transactions.fields.label')}
            data-autofocus
          />
        )}
      </LabelSuggestionField>
    );
  }

  if (!locked) {
    return (
      <label>
        <span>{t('transactions.fields.label')}</span>
        <input
          aria-describedby={showErrors && errors.rawLabel ? `${errorId}-rawLabel` : undefined}
          aria-invalid={showErrors && errors.rawLabel ? true : undefined}
          aria-label={t('transactions.fields.label')}
          data-autofocus
          onChange={(event) => onChange('rawLabel', event.target.value)}
          value={values.rawLabel}
        />
        {showErrors && errors.rawLabel ? (
          <small id={`${errorId}-rawLabel`}>{t('transactions.validation.rawLabel')}</small>
        ) : null}
      </label>
    );
  }

  return (
    <>
      <label>
        <span>{t('transactions.fields.displayLabel')}</span>
        <input
          aria-describedby={showErrors && errors.userLabel ? `${errorId}-userLabel` : undefined}
          aria-invalid={showErrors && errors.userLabel ? true : undefined}
          aria-label={t('transactions.fields.displayLabel')}
          data-autofocus
          onChange={(event) => onChange('userLabel', event.target.value)}
          value={values.userLabel}
        />
        {showErrors && errors.userLabel ? (
          <small id={`${errorId}-userLabel`}>{t('transactions.validation.userLabel')}</small>
        ) : null}
      </label>
      <label>
        <span>{t('transactions.fields.rawLabel')}</span>
        <input
          aria-describedby={`${errorId}-rawLabelHint`}
          aria-label={t('transactions.fields.rawLabel')}
          readOnly
          value={values.rawLabel}
        />
        <small className={styles.hint} id={`${errorId}-rawLabelHint`}>
          {t('transactions.form.rawLabelLocked')}
        </small>
      </label>
    </>
  );
}
