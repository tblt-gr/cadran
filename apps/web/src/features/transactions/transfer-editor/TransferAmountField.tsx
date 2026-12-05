import type { AmountVariation } from '@cadran/api-client';
import { useEffect, useId, useRef } from 'react';
import { InsufficientBalanceMessage } from '@/features/transactions/insufficient-balance/InsufficientBalanceMessage';
import { AmountVariationHint } from '@/features/transactions/label-suggestions/AmountVariationHint';

interface TransferAmountFieldProps {
  disabled: boolean;
  error: string | null;
  /**
   * The amount would put the source below zero: `refused` once the server said so, and the input
   * then takes focus. `day` is the first negative day when known.
   */
  insufficient?: { day: string | null; refused: boolean } | null;
  label: string;
  onChange: (value: string) => void;
  value: string;
  /** Spread of the amounts of the previous transfer just copied. */
  variation?: AmountVariation | null;
}

/** One leg amount of the transfer with its messages. */
export function TransferAmountField({
  disabled,
  error,
  insufficient = null,
  label,
  onChange,
  value,
  variation = null,
}: TransferAmountFieldProps) {
  const errorId = useId();
  const insufficientId = useId();
  const variationId = useId();
  const input = useRef<HTMLInputElement>(null);
  const refused = insufficient?.refused === true;

  useEffect(() => {
    if (refused) input.current?.focus();
  }, [refused]);

  return (
    <label>
      <span>{label}</span>
      <input
        aria-describedby={
          [
            error ? errorId : null,
            insufficient ? insufficientId : null,
            variation ? variationId : null,
          ]
            .filter(Boolean)
            .join(' ') || undefined
        }
        aria-invalid={error || insufficient ? true : undefined}
        aria-label={label}
        autoComplete="off"
        disabled={disabled}
        inputMode="decimal"
        onChange={(event) => onChange(event.target.value)}
        ref={input}
        spellCheck={false}
        value={value}
      />
      {error ? <small id={errorId}>{error}</small> : null}
      {insufficient ? (
        <small id={insufficientId}>
          <InsufficientBalanceMessage date={insufficient.day} />
        </small>
      ) : null}
      {variation ? <AmountVariationHint id={variationId} variation={variation} /> : null}
    </label>
  );
}
