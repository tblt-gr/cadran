import type { Account } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { MoneyValue } from '@/components/ui/money-value/MoneyValue';
import { SkeletonBlock } from '@/components/ui/skeleton/Skeleton';
import { CategoryMark } from '@/features/categories/category-mark/CategoryMark';
import { AMOUNT_MASK } from '@/lib/amountPrivacy';
import { formatAmount, formatCalendarAbbreviatedDay } from '@/lib/decimal';
import type { LabelSuggestion } from './labelSuggestion';
import { matchedLabelStart } from './matchedLabelStart';
import styles from './LabelSuggestionField.module.css';

interface SuggestionOptionProps {
  accounts: Account[];
  active?: boolean;
  id?: string;
  onApply?: () => void;
  /** What is typed in the label: its matched start is set in bold. */
  query?: string;
  /** `null` is the loading option: the same markup with blocks in place of the values. */
  suggestion: LabelSuggestion | null;
}

/** One previous entry on two lines: label and amount, then where it went, when and how often. */
export function SuggestionOption({
  accounts,
  active = false,
  id,
  onApply,
  query = '',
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

  const formattedAmount =
    amount === null ? null : formatAmount(amount.value, amount.assetCode, i18n.language);
  const details: string[] = [];
  if (suggestion !== null) {
    if (suggestion.kind === 'TRANSFER') {
      details.push(
        `${accountLabel(suggestion.sourceAccountId) ?? '-'} > ${accountLabel(suggestion.targetAccountId) ?? '-'}`,
      );
    } else {
      const account = accountLabel(suggestion.accountId);
      if (account !== null) details.push(account);
    }
  }
  const date =
    suggestion === null
      ? null
      : formatCalendarAbbreviatedDay(suggestion.lastBookedOn, i18n.language);
  const repeated = suggestion !== null && suggestion.occurrences >= 2;
  const accessibleName =
    suggestion === null || formattedAmount === null
      ? undefined
      : [
          suggestion.label,
          formattedAmount.includes(AMOUNT_MASK) ? t('privacy.hidden') : formattedAmount,
          ...(suggestion.kind === 'TRANSACTION' && suggestion.categoryLabel !== null
            ? [suggestion.categoryLabel]
            : []),
          ...details,
          `${date}${repeated ? `, ${t('transactions.suggestions.occurrences', { count: suggestion.occurrences })}` : ''}`,
        ].join(', ');
  const match = suggestion === null ? null : matchedLabelStart(suggestion.label, query);

  return (
    <li
      aria-hidden={suggestion === null ? true : undefined}
      aria-label={accessibleName}
      aria-selected={suggestion === null ? undefined : active}
      className={styles.option}
      id={id}
      onClick={onApply}
      role={suggestion === null ? undefined : 'option'}
    >
      <span className={styles.main}>
        <span className={styles.title}>
          {suggestion === null ? (
            <span className={styles.mark}>
              <SkeletonBlock className={styles.markBlock} />
            </span>
          ) : suggestion.kind === 'TRANSACTION' && suggestion.categoryLabel !== null ? (
            <span className={styles.mark} title={suggestion.categoryLabel}>
              <CategoryMark color={suggestion.categoryColor} icon={suggestion.categoryIcon} />
            </span>
          ) : null}
          <strong className={styles.label} title={suggestion?.label}>
            {suggestion === null ? (
              <SkeletonBlock className={styles.block} />
            ) : match === null ? (
              suggestion.label
            ) : (
              <>
                {suggestion.label.slice(0, match.start)}
                <mark className={styles.match}>
                  {suggestion.label.slice(match.start, match.end)}
                </mark>
                {suggestion.label.slice(match.end)}
              </>
            )}
          </strong>
        </span>
        <MoneyValue
          className={styles.amount}
          skeletonClassName={styles.block}
          value={formattedAmount}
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
              <span className={styles.detail} title={details[0]}>
                <span className={styles.ellipsis}>{details[0]}</span>
              </span>
            ) : (
              <>
                {accountLabel(suggestion.accountId) === null ? null : (
                  <span className={styles.detail} title={accountLabel(suggestion.accountId) ?? ''}>
                    <span className={styles.ellipsis}>{accountLabel(suggestion.accountId)}</span>
                  </span>
                )}
              </>
            )}
            <span className={styles.date} data-visual-mask>
              {date}
              {repeated ? (
                <span className={styles.count}>
                  {t('transactions.suggestions.occurrences', { count: suggestion.occurrences })}
                </span>
              ) : null}
            </span>
          </>
        )}
      </span>
    </li>
  );
}
