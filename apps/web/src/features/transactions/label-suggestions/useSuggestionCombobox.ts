import { useId, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import type { SuggestionKind, SuggestionOfKind } from './labelSuggestion';
import { useLabelSuggestions } from './useLabelSuggestions';

interface SuggestionComboboxOptions<K extends SuggestionKind> {
  kind: K;
  onApply: (suggestion: SuggestionOfKind<K>) => void;
  onType: (value: string) => void;
  value: string;
}

/**
 * State and keyboard behaviour of the label combobox (ARIA 1.2): the list opens on typing, no
 * option is active until an arrow moves to one, so Enter alone still submits the form.
 */
export function useSuggestionCombobox<K extends SuggestionKind>({
  kind,
  onApply,
  onType,
  value,
}: SuggestionComboboxOptions<K>) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // Only a typed text is searched: neither the value the field starts with nor an applied label.
  const [typed, setTyped] = useState(false);
  const { failed, items, loading, settled } = useLabelSuggestions(kind, typed ? value : '');
  // The active option belongs to one result set: another set starts with none.
  const [selection, setSelection] = useState<{ key: string; index: number }>({
    key: '',
    index: -1,
  });
  const key = items.map((item) => item.label).join('\n');
  const activeIndex =
    selection.key === key && selection.index < items.length ? selection.index : -1;
  const expanded = open && (loading || items.length > 0);
  const optionId = (index: number) => `${listId}-option-${index}`;

  function apply(suggestion: SuggestionOfKind<K>) {
    setOpen(false);
    setTyped(false);
    onApply(suggestion);
    input.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape' && expanded) {
      // Closes the list only: the dialog behind it stays, with the typed text.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!expanded) {
        if (typed) {
          event.preventDefault();
          setOpen(true);
        }
        return;
      }
      if (items.length === 0) return;
      event.preventDefault();
      const down = event.key === 'ArrowDown';
      const next =
        activeIndex === -1 && !down
          ? items.length - 1
          : (activeIndex + (down ? 1 : -1) + items.length) % items.length;
      setSelection({ key, index: next });
      document.getElementById(optionId(next))?.scrollIntoView?.({ block: 'nearest' });
      return;
    }

    const active = items[activeIndex];
    if (event.key === 'Enter' && expanded && active) {
      event.preventDefault();
      apply(active);
    }
  }

  return {
    activeIndex,
    apply,
    expanded,
    failed,
    items,
    listId,
    loading,
    optionId,
    /** The number of a result set to announce, zero while there is none to. */
    announced: expanded && settled ? items.length : 0,
    inputProps: {
      'aria-activedescendant': expanded && activeIndex >= 0 ? optionId(activeIndex) : undefined,
      'aria-autocomplete': 'list' as const,
      'aria-controls': listId,
      'aria-expanded': expanded,
      autoComplete: 'off',
      onBlur: () => setOpen(false),
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        setTyped(true);
        setOpen(true);
        setSelection({ key: '', index: -1 });
        onType(event.target.value);
      },
      onKeyDown,
      ref: input,
      role: 'combobox' as const,
      value,
    },
  };
}
