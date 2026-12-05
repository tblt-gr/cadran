import type { AmountVariation } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { formatAmount } from '@/lib/decimal';
import styles from './LabelSuggestionField.module.css';

/** Under the amount just copied: how much it moved over the last occurrences. */
export function AmountVariationHint({ id, variation }: { id: string; variation: AmountVariation }) {
  const { i18n, t } = useTranslation();
  const money = (amount: AmountVariation['min']) =>
    formatAmount(amount.value, amount.assetCode, i18n.language);

  return (
    <small className={styles.variation} data-visual-mask id={id}>
      {t('transactions.suggestions.variation', {
        min: money(variation.min),
        max: money(variation.max),
      })}
    </small>
  );
}
