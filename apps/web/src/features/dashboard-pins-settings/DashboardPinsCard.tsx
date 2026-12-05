import type { InterfacePreferences } from '@cadran/api-client';
import { useState } from 'react';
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
  /** `null` while the preferences load: the title, help and controls stay real, disabled. */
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

  return (
    <section aria-labelledby="settings-dashboard-pins-title" className={`card ${styles.section}`}>
      <header>
        <h3 id="settings-dashboard-pins-title">{t('dashboard.pins.settings.title')}</h3>
      </header>
      <p className={styles.help}>
        {t('dashboard.pins.settings.help', { max: MAX_DASHBOARD_PINS })}
      </p>
      {loaded && pins.length === 0 ? (
        <p className={styles.help}>{t('dashboard.pins.settings.empty')}</p>
      ) : (
        <ol aria-label={t('dashboard.pins.settings.title')} className={styles.entries}>
          {loaded
            ? pins.map((pin, index) => (
                <PinnedEntryRow
                  buttonRef={(direction) => focus.buttonRef(pinId(pin), direction)}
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
    </section>
  );
}
