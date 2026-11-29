import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/ui/form-layout/FormField';
import type { FormValues } from './recurrenceFormValues';

interface RecurrenceAdvancedFieldsProps {
  amountTolerance: string;
  counterparty: string;
  toleranceInvalid: boolean;
  onChange: <K extends keyof FormValues>(field: K, value: FormValues[K]) => void;
}

/** The optional matching fields kept in the collapsed advanced section. */
export function RecurrenceAdvancedFields({
  amountTolerance,
  counterparty,
  toleranceInvalid,
  onChange,
}: RecurrenceAdvancedFieldsProps) {
  const { t } = useTranslation();

  return (
    <>
      <FormField label={t('recurrences.fields.counterparty')}>
        {({ fieldId }) => (
          <input
            id={fieldId}
            onChange={(event) => onChange('counterparty', event.target.value)}
            value={counterparty}
          />
        )}
      </FormField>
      <FormField
        error={toleranceInvalid ? t('recurrences.validation.tolerance') : undefined}
        label={t('recurrences.fields.tolerance')}
      >
        {({ fieldId, describedBy }) => (
          <input
            aria-describedby={describedBy}
            aria-invalid={toleranceInvalid ? true : undefined}
            autoComplete="off"
            id={fieldId}
            inputMode="decimal"
            onChange={(event) => onChange('amountTolerance', event.target.value)}
            spellCheck={false}
            value={amountTolerance}
          />
        )}
      </FormField>
    </>
  );
}
