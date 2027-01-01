import { useTranslation } from 'react-i18next';
import type { AccountErrorKind } from '@/features/accounts/accountError';
import { formatCalendarDay } from '@/lib/decimal';
import { InsufficientBalanceMessage } from '@/features/transactions/insufficient-balance/InsufficientBalanceMessage';

interface AccountSubmitErrorProps {
  error: AccountErrorKind;
  /** The day the refusal names (ISO 8601): the first negative one, or the last movement of the account. */
  day: string | null;
}

/** The refusal of an account save, naming the day to blame when the server gave one. */
export function AccountSubmitError({ error, day }: AccountSubmitErrorProps) {
  const { i18n, t } = useTranslation();

  return (
    <p className="form-alert" role="alert">
      {error === 'insufficientBalance' ? (
        <InsufficientBalanceMessage date={day} write="reconfiguration" />
      ) : error === 'closingBeforeMovement' && day !== null ? (
        t('accounts.errors.closingBeforeMovementDated', {
          date: formatCalendarDay(day, i18n.language),
        })
      ) : (
        t(`accounts.errors.${error}`)
      )}
    </p>
  );
}
