import { useId, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import styles from './MultiSelect.module.css';

export function MultiSelect<T extends string>({
  options,
  value,
  onChange,
  label,
  emptyLabel = 'Tous les types',
  countLabel = (count) => `${count} types`,
}: {
  options: readonly { value: T; label: string }[];
  value: readonly T[];
  onChange: (value: T[]) => void;
  label: string;
  emptyLabel?: string;
  /** Summary shown when several options are selected. */
  countLabel?: (count: number) => string;
}) {
  const labelId = useId();
  const summaryId = useId();
  const listId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const current =
    value.length === 0
      ? emptyLabel
      : value.length === 1
        ? (options.find((option) => option.value === value[0])?.label ?? value[0])
        : countLabel(value.length);

  function toggle(type: T) {
    onChange(value.includes(type) ? value.filter((item) => item !== type) : [...value, type]);
  }

  function onBlur(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }
  }

  return (
    <div className={styles.field} onBlur={onBlur} onKeyDown={onKeyDown}>
      <span id={labelId}>{label}</span>
      <div className={styles.control}>
        <button
          aria-controls={listId}
          aria-expanded={open}
          aria-labelledby={`${labelId} ${summaryId}`}
          className={styles.trigger}
          onClick={() => setOpen((currentOpen) => !currentOpen)}
          ref={trigger}
          type="button"
        >
          <span id={summaryId}>{current}</span>
        </button>
        {/* Every possible summary, unseen: the widest sets the width, so selecting shifts nothing. */}
        <div aria-hidden="true" className={styles.sizer} data-sizer>
          {[...options.map((option) => option.label), emptyLabel, countLabel(options.length)].map(
            (text, index) => (
              <span key={index}>{text}</span>
            ),
          )}
        </div>
      </div>
      {open ? (
        // Focusable so that pressing a label keeps the focus inside the field instead of closing it.
        <div
          aria-labelledby={labelId}
          className={styles.list}
          id={listId}
          role="group"
          tabIndex={-1}
        >
          {options.map(({ value: type, label: optionLabel }) => (
            <label key={type}>
              <input checked={value.includes(type)} onChange={() => toggle(type)} type="checkbox" />
              <span>{optionLabel}</span>
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}
