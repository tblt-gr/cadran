import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/ui/form-layout/FormField';
import { FormSection } from '@/components/ui/form-layout/FormSection';
import type {
  TransactionFormErrors,
  TransactionFormValues,
} from '@/features/transactions/transaction-form/transactionFormValues';
import { LABELLED_FIELDS, type LabelledField } from './advancedFields';

interface AdvancedTransactionFieldsProps {
  errors: TransactionFormErrors;
  /** The edited row is still loading: no choice may read as its value. */
  loadingRow?: boolean;
  onChange: <K extends LabelledField>(field: K, value: TransactionFormValues[K]) => void;
  onToggle: (open: boolean) => void;
  open: boolean;
  /** Offers the rejection of a pending transaction, which only an edit can do. */
  rejectable: boolean;
  showErrors: boolean;
  /** Why the state cannot change any more, or `null` while it can. */
  stateLockedHint: string | null;
  /** The date is later this month: the row can only be pending, the hint sits under the date. */
  statePlanned?: boolean;
  /** Id of the planned-date hint rendered under the date. */
  upcomingHintId: string;
  values: Pick<TransactionFormValues, LabelledField | 'splitMode'>;
}

/** Whether a field holds something other than what a new manual entry starts with. */
function filled(field: LabelledField, values: Pick<TransactionFormValues, LabelledField>) {
  return field === 'state' ? values.state !== 'BOOKED' : values[field] !== '';
}

/**
 * Counterparty, state, secondary dates and note of a transaction. They stay
 * folded by default; the summary names those holding a value so nothing is hidden
 * without a trace, and the form opens the section when one of them is invalid.
 */
export function AdvancedTransactionFields({
  errors,
  loadingRow = false,
  onChange,
  onToggle,
  open,
  rejectable,
  showErrors,
  stateLockedHint,
  statePlanned = false,
  upcomingHintId,
  values,
}: AdvancedTransactionFieldsProps) {
  const { t } = useTranslation();
  const filledNames = loadingRow
    ? []
    : LABELLED_FIELDS.filter((field) => filled(field, values)).map((field) =>
        t(`transactions.fields.${field}`),
      );

  return (
    <FormSection
      meta={filledNames.length > 0 ? filledNames.join(', ') : undefined}
      onToggle={onToggle}
      open={open}
      title={t('transactions.form.advanced')}
    >
      <FormField
        error={
          showErrors && errors.counterparty ? t('transactions.validation.counterparty') : undefined
        }
        label={t('transactions.fields.counterparty')}
      >
        {({ fieldId, describedBy }) => (
          <input
            aria-describedby={describedBy}
            aria-invalid={showErrors && errors.counterparty ? true : undefined}
            id={fieldId}
            onChange={(event) => onChange('counterparty', event.target.value)}
            value={values.counterparty}
          />
        )}
      </FormField>

      <FormField hint={stateLockedHint ?? undefined} label={t('transactions.fields.state')}>
        {({ fieldId, describedBy }) => (
          <select
            aria-describedby={describedBy ?? (statePlanned ? upcomingHintId : undefined)}
            disabled={stateLockedHint !== null}
            id={fieldId}
            onChange={(event) =>
              onChange('state', event.target.value as TransactionFormValues['state'])
            }
            value={loadingRow ? '' : values.state}
          >
            {loadingRow ? <option value="" /> : null}
            <option value="PENDING">{t('transactions.states.PENDING')}</option>
            <option disabled={statePlanned} value="BOOKED">
              {t('transactions.states.BOOKED')}
            </option>
            {rejectable ? (
              <option value="REJECTED">{t('transactions.states.REJECTED')}</option>
            ) : null}
          </select>
        )}
      </FormField>

      <FormField
        error={showErrors && errors.valueOn ? t('transactions.validation.valueOn') : undefined}
        label={t('transactions.fields.valueOn')}
      >
        {({ fieldId, describedBy }) => (
          <input
            aria-describedby={describedBy}
            aria-invalid={showErrors && errors.valueOn ? true : undefined}
            id={fieldId}
            onChange={(event) => onChange('valueOn', event.target.value)}
            type="date"
            value={values.valueOn}
          />
        )}
      </FormField>

      <FormField
        error={
          showErrors && errors.authorizedOn ? t('transactions.validation.authorizedOn') : undefined
        }
        label={t('transactions.fields.authorizedOn')}
      >
        {({ fieldId, describedBy }) => (
          <input
            aria-describedby={describedBy}
            aria-invalid={showErrors && errors.authorizedOn ? true : undefined}
            id={fieldId}
            onChange={(event) => onChange('authorizedOn', event.target.value)}
            type="date"
            value={values.authorizedOn}
          />
        )}
      </FormField>

      <FormField
        error={showErrors && errors.note ? t('transactions.validation.note') : undefined}
        fullWidth
        label={t('transactions.fields.note')}
      >
        {({ fieldId, describedBy }) => (
          <input
            aria-describedby={describedBy}
            aria-invalid={showErrors && errors.note ? true : undefined}
            id={fieldId}
            onChange={(event) => onChange('note', event.target.value)}
            value={values.note}
          />
        )}
      </FormField>
    </FormSection>
  );
}
