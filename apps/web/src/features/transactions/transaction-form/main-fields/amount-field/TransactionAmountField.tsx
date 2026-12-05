import type { AmountVariation } from '@cadran/api-client';
import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/ui/form-layout/FormField';
import {
  hasRecordedAmount,
  SignedAmountHint,
} from '@/components/ui/signed-amount-hint/SignedAmountHint';
import { AmountVariationHint } from '@/features/transactions/label-suggestions/AmountVariationHint';
import { InsufficientBalanceMessage } from '@/features/transactions/insufficient-balance/InsufficientBalanceMessage';
import type { AmountDirection } from '@/lib/signedAmount';
import styles from './TransactionAmountField.module.css';

interface TransactionAmountFieldProps {
  assetCode: string;
  direction: AmountDirection | null;
  /**
   * The amount would put the account below zero: `refused` once the server said so (the input then
   * takes focus), otherwise a client hint. `day` is the first negative day when known.
   */
  insufficient: { day: string | null; refused: boolean } | null;
  /** Already gated on the form having tried to submit. */
  invalid: boolean;
  onChange: (value: string) => void;
  value: string;
  /** Spread of the amounts of the previous entry just copied. */
  variation?: AmountVariation | null;
}

/** The amount, with the figure it will record and the overdraft warning or refusal. */
export function TransactionAmountField({
  assetCode,
  direction,
  insufficient,
  invalid,
  onChange,
  value,
  variation = null,
}: TransactionAmountFieldProps) {
  const { t } = useTranslation();
  const amountHintId = useId();
  const variationId = useId();
  const input = useRef<HTMLInputElement>(null);
  const refused = insufficient?.refused === true;

  useEffect(() => {
    if (refused) input.current?.focus();
  }, [refused]);

  return (
    <FormField
      error={
        invalid || insufficient ? (
          <>
            {invalid ? (
              <span className={styles.line}>{t('transactions.validation.amount')}</span>
            ) : null}
            {insufficient ? (
              <span className={styles.line}>
                <InsufficientBalanceMessage date={insufficient.day} />
              </span>
            ) : null}
          </>
        ) : undefined
      }
      label={t('transactions.fields.amount')}
    >
      {({ fieldId, describedBy }) => (
        <>
          <input
            aria-describedby={
              [
                hasRecordedAmount(value) ? amountHintId : null,
                variation ? variationId : null,
                describedBy,
              ]
                .filter(Boolean)
                .join(' ') || undefined
            }
            aria-invalid={invalid || insufficient ? true : undefined}
            autoComplete="off"
            id={fieldId}
            inputMode="decimal"
            onChange={(event) => onChange(event.target.value)}
            ref={input}
            spellCheck={false}
            value={value}
          />
          {/* Stays beside an overdraft warning: the figure is what caused it. */}
          <SignedAmountHint
            assetCode={assetCode}
            direction={direction}
            id={amountHintId}
            recordedOnly
            typed={value}
          />
          {variation ? <AmountVariationHint id={variationId} variation={variation} /> : null}
        </>
      )}
    </FormField>
  );
}
