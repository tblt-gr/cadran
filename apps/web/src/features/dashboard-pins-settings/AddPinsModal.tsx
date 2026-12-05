import type { GoalSummary } from '@cadran/api-client';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import { Modal } from '@/components/ui/modal/Modal';
import {
  goalPin,
  indicatorPin,
  isPinned,
  MAX_DASHBOARD_PINS,
  PINNABLE_INDICATORS,
  pinId,
  type DashboardPin,
} from '@/features/pins/dashboardPins';
import styles from './DashboardPinsCard.module.css';

interface AddPinsModalProps {
  pins: readonly DashboardPin[];
  goals: readonly GoalSummary[];
  goalsFailed: boolean;
  onRetryGoals: () => void;
  onAdd: (added: DashboardPin[]) => void;
  close: () => void;
}

/** Picks indicators and goals not yet pinned, no more than the free slots. */
export function AddPinsModal({
  pins,
  goals,
  goalsFailed,
  onRetryGoals,
  onAdd,
  close,
}: AddPinsModalProps) {
  const { t } = useTranslation();
  const hintId = useId();
  const [chosen, setChosen] = useState<DashboardPin[]>([]);
  const free = MAX_DASHBOARD_PINS - pins.length;
  const full = chosen.length >= free;

  const toggle = (pin: DashboardPin) =>
    setChosen((current) =>
      isPinned(current, pin)
        ? current.filter((candidate) => pinId(candidate) !== pinId(pin))
        : [...current, pin],
    );
  const choice = (pin: DashboardPin, label: string) => {
    const checked = isPinned(chosen, pin);
    return (
      <li key={pinId(pin)}>
        <label className={styles.choice}>
          <input
            aria-describedby={hintId}
            checked={checked}
            disabled={!checked && full}
            onChange={() => toggle(pin)}
            type="checkbox"
          />
          <span>{label}</span>
        </label>
      </li>
    );
  };
  const indicators = PINNABLE_INDICATORS.map(indicatorPin).filter((pin) => !isPinned(pins, pin));
  const pinnableGoals = goals.filter((goal) => !isPinned(pins, goalPin(goal.id)));

  return (
    <Modal close={close} intent="create" title={t('dashboard.pins.add.title')}>
      <ModalForm
        onSubmit={(event) => {
          event.preventDefault();
          onAdd(chosen);
          close();
        }}
      >
        <p className={styles.help} id={hintId}>
          {t('dashboard.pins.add.remaining', { count: free })}
        </p>
        <fieldset className={styles.group}>
          <legend>{t('dashboard.pins.add.indicators')}</legend>
          <ul className={styles.choices}>
            {indicators.map((pin) =>
              pin.kind === 'KPI' ? choice(pin, t(`reports.metrics.${pin.key}`)) : null,
            )}
          </ul>
        </fieldset>
        <fieldset className={styles.group}>
          <legend>{t('dashboard.pins.add.goals')}</legend>
          {goalsFailed ? (
            <p role="alert">
              {t('goals.mark.error')}{' '}
              <button className="secondary-action" onClick={onRetryGoals} type="button">
                {t('actions.retry')}
              </button>
            </p>
          ) : pinnableGoals.length === 0 ? (
            <p className={styles.help}>{t('dashboard.pins.add.noGoal')}</p>
          ) : (
            <ul className={styles.choices}>
              {pinnableGoals.map((goal) => choice(goalPin(goal.id), goal.label))}
            </ul>
          )}
        </fieldset>
        <ModalActions>
          <button className="secondary-action" onClick={close} type="button">
            {t('actions.cancel')}
          </button>
          <button className="primary-action" disabled={chosen.length === 0} type="submit">
            {t('dashboard.pins.add.submit')}
          </button>
        </ModalActions>
      </ModalForm>
    </Modal>
  );
}
