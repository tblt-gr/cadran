import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/ui/form-layout/FormField';
import {
  hasRecordedAmount,
  SignedAmountHint,
} from '@/components/ui/signed-amount-hint/SignedAmountHint';
import type { AmountDirection } from '@/lib/signedAmount';

interface RecurrenceAmountFieldProps {
  assetCode: string;
  direction: AmountDirection | null;
  /** Already gated on the form having tried to submit. */
  invalid: boolean;
  onChange: (value: string) => void;
  value: string;
}

/** The expected amount, with the signed figure it will record. */
export function RecurrenceAmountField({
  assetCode,
  direction,
  invalid,
  onChange,
  value,
}: RecurrenceAmountFieldProps) {
  const { t } = useTranslation();
  const amountHintId = useId();

  return (
    <FormField
      error={invalid ? t('recurrences.validation.amount') : undefined}
      // An invalid amount records nothing, so the figure and the error never compete.
      hint={
        hasRecordedAmount(value) ? (
          <SignedAmountHint
            assetCode={assetCode}
            direction={direction}
            id={amountHintId}
            recordedOnly
            typed={value}
          />
        ) : undefined
      }
      label={t('recurrences.fields.amount')}
    >
      {({ fieldId, describedBy }) => (
        <input
          aria-describedby={describedBy}
          aria-invalid={invalid ? true : undefined}
          autoComplete="off"
          id={fieldId}
          inputMode="decimal"
          onChange={(event) => onChange(event.target.value)}
          spellCheck={false}
          value={value}
        />
      )}
    </FormField>
  );
}
