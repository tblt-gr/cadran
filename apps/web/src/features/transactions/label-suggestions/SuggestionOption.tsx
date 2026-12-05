import type { Account } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { ColorDot } from '@/components/ui/color-dot/ColorDot';
import { MoneyValue } from '@/components/ui/money-value/MoneyValue';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { canonicalCategoryColor } from '@/features/categories/category-color';
import { formatAmount, formatCalendarAbbreviatedDay } from '@/lib/decimal';
import type { LabelSuggestion } from './labelSuggestion';
import styles from './LabelSuggestionField.module.css';

interface SuggestionOptionProps {
  accounts: Account[];
  active?: boolean;
  id?: string;
  onApply?: () => void;
  /** `null` is the loading option: the same markup with blocks in place of the values. */
  suggestion: LabelSuggestion | null;
}

/** One previous entry: its label and amount, then where it went and when it last happened. */
export function SuggestionOption({
  accounts,
  active = false,
  id,
  onApply,
  suggestion,
}: SuggestionOptionProps) {
  const { i18n, t } = useTranslation();
  const accountLabel = (accountId: string | null) =>
    accounts.find((account) => account.id === accountId)?.label ?? null;
  const amount =
    suggestion === null
      ? null
      : suggestion.kind === 'TRANSFER'
        ? suggestion.sourceAmount
        : suggestion.amount;

  return (
    <li
      aria-hidden={suggestion === null ? true : undefined}
      aria-selected={suggestion === null ? undefined : active}
      className={styles.option}
      id={id}
      onClick={onApply}
      role={suggestion === null ? undefined : 'option'}
    >
      <span className={styles.main}>
        <strong className={styles.label}>
          {suggestion === null ? <SkeletonBlock className={styles.block} /> : suggestion.label}
        </strong>
        <MoneyValue
          className={styles.amount}
          skeletonClassName={styles.block}
          value={
            amount === null ? null : formatAmount(amount.value, amount.assetCode, i18n.language)
          }
        />
      </span>
      <span className={styles.meta}>
        {suggestion === null ? (
          <>
            <span className={styles.detail}>
              <SkeletonBlock className={styles.block} />
            </span>
            <span className={styles.date}>
              <SkeletonBlock className={styles.block} />
            </span>
          </>
        ) : (
          <>
            {suggestion.kind === 'TRANSFER' ? (
              <span className={styles.detail}>
                {`${accountLabel(suggestion.sourceAccountId) ?? '-'} > ${accountLabel(suggestion.targetAccountId) ?? '-'}`}
              </span>
            ) : (
              <>
                {suggestion.categoryLabel === null ? null : (
                  <span className={styles.detail}>
                    <ColorDot color={canonicalCategoryColor(suggestion.categoryColor)} />
                    {suggestion.categoryLabel}
                  </span>
                )}
                {accountLabel(suggestion.accountId) === null ? null : (
                  <span className={styles.detail}>{accountLabel(suggestion.accountId)}</span>
                )}
              </>
            )}
            <span className={styles.date} data-visual-mask>
              {t('transactions.suggestions.lastSeen', {
                date: formatCalendarAbbreviatedDay(suggestion.lastBookedOn, i18n.language),
              })}
            </span>
          </>
        )}
      </span>
    </li>
  );
}
