import { AMOUNT_MASK, areAmountsHidden } from '@/lib/amountPrivacy';
import { MoneyValue } from '@/components/ui/money-value/MoneyValue';
import { shownAmount } from '@/lib/shownAmount';
import type { NetWorthChange } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { formatAmount } from '@/lib/decimal';
import { formatSharePercent } from '@/lib/formatSharePercent';
import { deltaDirection } from './deltaDirection';
import styles from './NetWorthDelta.module.css';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';

const ACCESSIBLE_LABEL = {
  down: 'dashboard.netWorth.decreaseAccessible',
  flat: 'dashboard.netWorth.stableAccessible',
  up: 'dashboard.netWorth.increaseAccessible',
} as const;

interface NetWorthDeltaProps {
  delta: NetWorthChange;
}

/**
 * The movement since the compared day, and its rate when one exists.
 *
 * The two fail apart: a real movement measured against a zero or negative
 * base keeps its amount and states why no percentage follows. The direction
 * is read from the sign of the canonical string, never from a `Number`, and
 * is carried by an accessible label as well as by the arrow and the colour.
 */
export function NetWorthDelta({ delta }: NetWorthDeltaProps) {
  const { i18n, t } = useTranslation();

  if (delta.amount === null) {
    return (
      <p className={styles.delta}>
        <EmptyValue
          label={t('states.notCalculable.label')}
          reason={delta.amountReason ? t(`dashboard.netWorth.reasons.${delta.amountReason}`) : null}
        />
      </p>
    );
  }

  if (areAmountsHidden())
    return (
      <p className={styles.delta}>
        <MoneyValue value={AMOUNT_MASK} />
        {delta.ratePercentDisplay === null ? null : <MoneyValue value={AMOUNT_MASK} />}
      </p>
    );

  const direction = deltaDirection(delta.amount.value);
  const shown = shownAmount(delta.amount);
  const figure = formatAmount(shown.value, shown.assetCode, i18n.language);
  // The label names the direction in words, so the amount inside it stays
  // unsigned: "decrease of minus 1 740 euros" reads as a double negative.
  const spoken = formatAmount(shown.value.replace(/^-/, ''), shown.assetCode, i18n.language);

  return (
    <p className={styles.delta} data-visual-mask>
      <span
        role="img"
        aria-label={t(ACCESSIBLE_LABEL[direction], { amount: spoken })}
        className={styles[direction]}
        data-tone={direction}
      >
        {direction === 'flat' ? null : (
          <Icon name={direction === 'down' ? 'arrow-down' : 'arrow-up'} size={16} />
        )}
        <span aria-hidden="true">{figure}</span>
      </span>
      {delta.ratePercentDisplay === null ? (
        <span className={styles.unavailable}>
          {delta.rateReason ? t(`dashboard.netWorth.rateReasons.${delta.rateReason}`) : null}
        </span>
      ) : (
        <span className={`${styles.rate} ${styles[direction]}`} data-tone={direction}>
          {formatSharePercent(delta.ratePercentDisplay)}
        </span>
      )}
    </p>
  );
}
