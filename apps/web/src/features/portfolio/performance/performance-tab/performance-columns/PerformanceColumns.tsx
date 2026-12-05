import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { PerformanceColumnsForm } from './PerformanceColumnsForm';
import styles from './PerformanceColumns.module.css';

/** The column button of the performance table and the list it opens. */
export function PerformanceColumns({
  selected,
  onChange,
  disabled = false,
}: {
  selected: readonly string[];
  onChange: (next: readonly string[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const label = t('portfolio.performance.columnsLabel');
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus();

    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    }

    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <div
      className={styles.picker}
      onBlur={(event) => {
        // Tabbing out closes it; a press on a label keeps the focus inside the panel.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
      ref={container}
    >
      <button
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        aria-label={label}
        className="icon-button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        ref={trigger}
        title={label}
        type="button"
      >
        <Icon name="columns" size={20} />
      </button>
      {open ? (
        <div
          aria-label={label}
          className={styles.panel}
          id={panelId}
          ref={panel}
          role="group"
          tabIndex={-1}
        >
          <PerformanceColumnsForm onChange={onChange} selected={selected} />
        </div>
      ) : null}
    </div>
  );
}
