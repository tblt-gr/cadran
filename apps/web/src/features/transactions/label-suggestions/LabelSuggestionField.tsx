import type { Account } from '@cadran/api-client';
import { useId, type ComponentPropsWithRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatCalendarAbbreviatedDay } from '@/lib/decimal';
import type { SuggestionKind, SuggestionOfKind } from './labelSuggestion';
import { SuggestionOption } from './SuggestionOption';
import { useSuggestionCombobox } from './useSuggestionCombobox';
import styles from './LabelSuggestionField.module.css';

const SKELETON_OPTIONS = 3;

interface LabelSuggestionFieldProps<K extends SuggestionKind> {
  accounts: Account[];
  /** Day of the entry the form was last filled from, while its label is untouched. */
  appliedOn: string | null;
  /** The label input, given the combobox props to spread onto it. */
  children: (props: ComponentPropsWithRef<'input'>) => ReactNode;
  /** The validation message of the label, already carrying the id the input points at. */
  error?: ReactNode;
  kind: K;
  label: string;
  onApply: (suggestion: SuggestionOfKind<K>) => void;
  onType: (value: string) => void;
  value: string;
}

/** A label input that offers the previous entries matching what is typed. */
export function LabelSuggestionField<K extends SuggestionKind>({
  accounts,
  appliedOn,
  children,
  error,
  kind,
  label,
  onApply,
  onType,
  value,
}: LabelSuggestionFieldProps<K>) {
  const { i18n, t } = useTranslation();
  const inputId = useId();
  const combobox = useSuggestionCombobox({ kind, onApply, onType, value });
  const { activeIndex, announced, expanded, items, listId, loading } = combobox;

  return (
    <div className={styles.field} data-field="">
      <label htmlFor={inputId}>{label}</label>
      <div className={styles.anchor}>
        {children({ ...combobox.inputProps, id: inputId })}
        <ul
          aria-busy={loading || undefined}
          aria-label={t('transactions.suggestions.list')}
          className={styles.list}
          hidden={!expanded}
          id={listId}
          // The input keeps the focus while the list is pressed or scrolled.
          onMouseDown={(event) => event.preventDefault()}
          role="listbox"
          // A scrolling list would otherwise take a Tab stop of its own.
          tabIndex={-1}
        >
          {!expanded
            ? null
            : loading
              ? Array.from({ length: SKELETON_OPTIONS }, (_, index) => (
                  <SuggestionOption accounts={accounts} key={index} suggestion={null} />
                ))
              : items.map((suggestion, index) => (
                  <SuggestionOption
                    accounts={accounts}
                    active={index === activeIndex}
                    id={combobox.optionId(index)}
                    key={suggestion.label}
                    onApply={() => combobox.apply(suggestion)}
                    query={value}
                    suggestion={suggestion}
                  />
                ))}
        </ul>
      </div>
      {error}
      {appliedOn === null ? null : (
        <small className={styles.hint}>
          {t('transactions.suggestions.appliedFrom', {
            date: formatCalendarAbbreviatedDay(appliedOn, i18n.language, { year: true }),
          })}
        </small>
      )}
      {combobox.failed ? (
        <small className={styles.hint}>{t('transactions.suggestions.unavailable')}</small>
      ) : null}
      <span aria-live="polite" className="sr-only">
        {announced > 0 ? t('transactions.suggestions.count', { count: announced }) : ''}
      </span>
    </div>
  );
}
