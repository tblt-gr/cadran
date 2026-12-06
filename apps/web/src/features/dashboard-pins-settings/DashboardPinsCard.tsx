import type { InterfacePreferences } from '@cadran/api-client';
import { useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  indicatorPin,
  MAX_DASHBOARD_PINS,
  movePin,
  pinId,
  withoutPin,
  withPins,
  type DashboardPin,
} from '@/features/pins/dashboardPins';
import { useMoveFocus, type MoveDirection } from '@/hooks/use-move-focus';
import { usePointerReorder } from '@/hooks/use-pointer-reorder';
import { AddPinsModal } from './AddPinsModal';
import { PinnedEntryRow } from './PinnedEntryRow';
import { usePinLabels } from './usePinLabels';
import styles from './DashboardPinsCard.module.css';

const DEFAULT_PINS: readonly DashboardPin[] = [
  indicatorPin('cashIncome'),
  indicatorPin('budgetExpenses'),
  indicatorPin('cashSavingsRate'),
];

/** Three rows stand in for the default cards while the preferences load. */
const LOADING_ROWS = [0, 1, 2];

interface DashboardPinsCardProps {
  /** `null` while the preferences load: the controls stay real, disabled. */
  preferences: InterfacePreferences | null;
  pending?: boolean;
  onChange?: (pins: DashboardPin[]) => void;
}

/** The cards of the dashboard summary, ordered: move, remove, add, and back to the defaults. */
export function DashboardPinsCard({
  preferences,
  pending = false,
  onChange,
}: DashboardPinsCardProps) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  const loaded = preferences !== null;
  const pins = preferences?.dashboardPins ?? [];
  const labels = usePinLabels(loaded);
  const focus = useMoveFocus(pins.map(pinId).join('|'), pending);
  const locked = !loaded || pending;
  const write = (next: DashboardPin[]) => onChange?.(next);
  const listRef = useRef<HTMLOListElement>(null);
  const [announcement, setAnnouncement] = useState('');
  const ids = pins.map(pinId);

  const moveTo = (from: number, to: number) => {
    const pin = pins[from];
    if (locked || !pin || to < 0 || to >= pins.length || from === to) return;
    const next = [...pins];
    next.splice(from, 1);
    next.splice(to, 0, pin);
    write(next);
    setAnnouncement(
      t('dashboard.pins.moved', {
        label: labels.labelOf(pin),
        position: to + 1,
        count: pins.length,
      }),
    );
  };
  const drag = usePointerReorder(ids, moveTo, listRef);
  const handleKeys = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'Escape' && drag.active()) {
      event.preventDefault();
      event.stopPropagation();
      drag.cancel();
      return;
    }
    const target =
      event.key === 'ArrowUp' ? index - 1 : event.key === 'ArrowDown' ? index + 1 : null;
    if (target === null) return;
    event.preventDefault();
    drag.cancel();
    focus.remember(pinId(pins[index]!), target < index ? 'up' : 'down');
    moveTo(index, target);
  };
  const dragStateOf = (id: string, index: number) => {
    const { preview } = drag;
    const from = preview ? ids.indexOf(preview.id) : -1;
    return {
      dragging: preview?.id === id,
      drop:
        preview && index === preview.target && preview.target !== from
          ? preview.target < from
            ? ('before' as const)
            : ('after' as const)
          : null,
    };
  };

  return (
    <>
      {loaded && pins.length === 0 ? (
        <p className={styles.help}>{t('dashboard.pins.settings.empty')}</p>
      ) : (
        <>
          <p className="sr-only" id="dashboard-pins-drag-help">
            {t('dashboard.pins.dragHelp')}
          </p>
          <p aria-atomic="true" aria-live="polite" className="sr-only">
            {announcement}
          </p>
          <ol
            aria-label={t('dashboard.pins.settings.title')}
            className={styles.entries}
            ref={listRef}
          >
            {loaded
              ? pins.map((pin, index) => (
                  <PinnedEntryRow
                    buttonRef={(direction) => focus.buttonRef(pinId(pin), direction)}
                    dragState={dragStateOf(pinId(pin), index)}
                    draggable={pins.length > 1}
                    handle={{
                      onKeyDown: (event) => handleKeys(event, index),
                      onLostPointerCapture: drag.cancel,
                      onPointerCancel: drag.cancel,
                      onPointerDown: (event) => drag.start(event, pinId(pin)),
                      onPointerMove: drag.update,
                      onPointerUp: drag.finish,
                    }}
                    id={pinId(pin)}
                    canMoveDown={index < pins.length - 1}
                    canMoveUp={index > 0}
                    disabled={locked}
                    key={pinId(pin)}
                    label={labels.labelOf(pin)}
                    onMove={(direction: MoveDirection) => {
                      focus.remember(pinId(pin), direction);
                      write(movePin(pins, index, direction === 'up' ? -1 : 1));
                    }}
                    onRemove={() => write(withoutPin(pins, pin))}
                  />
                ))
              : LOADING_ROWS.map((row) => (
                  <PinnedEntryRow
                    buttonRef={() => null}
                    dragState={{ dragging: false, drop: null }}
                    draggable={false}
                    handle={{}}
                    id={String(row)}
                    canMoveDown={false}
                    canMoveUp={false}
                    disabled
                    key={row}
                    label={null}
                    onMove={() => undefined}
                    onRemove={() => undefined}
                  />
                ))}
          </ol>
        </>
      )}
      <div className={styles.actions}>
        <button
          className="secondary-action"
          disabled={locked || pins.length >= MAX_DASHBOARD_PINS}
          onClick={() => setAdding(true)}
          type="button"
        >
          {t('dashboard.pins.settings.add')}
        </button>
        <button
          className="secondary-action"
          disabled={locked}
          onClick={() => write([...DEFAULT_PINS])}
          type="button"
        >
          {t('dashboard.pins.settings.reset')}
        </button>
      </div>
      {adding && loaded ? (
        <AddPinsModal
          close={() => setAdding(false)}
          goals={labels.pinnableGoals}
          goalsFailed={labels.goalsFailed}
          onAdd={(added) => write(withPins(pins, added))}
          onRetryGoals={labels.retryGoals}
          pins={pins}
        />
      ) : null}
    </>
  );
}
