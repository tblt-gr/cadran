import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import {
  isPinned,
  MAX_DASHBOARD_PINS,
  withoutPin,
  type DashboardPin,
} from '@/features/pins/dashboardPins';
import { useDashboardPins } from '@/features/pins/useDashboardPins';
import styles from './PinToggle.module.css';

/**
 * Pins or unpins one card of the dashboard summary and saves at once. Only the owner sees it;
 * a ninth card is refused with its reason rather than hidden.
 */
export function PinToggle({ label, pin }: { label: string; pin: DashboardPin }) {
  const { t } = useTranslation();
  const reasonId = useId();
  const { busy, owner, pins, write } = useDashboardPins();
  if (!owner || pins === undefined) return null;

  const pinned = isPinned(pins, pin);
  const full = !pinned && pins.length >= MAX_DASHBOARD_PINS;
  const name = t(pinned ? 'dashboard.pins.unpin' : 'dashboard.pins.pin', { label });

  return (
    <>
      <button
        aria-describedby={full ? reasonId : undefined}
        aria-label={name}
        aria-pressed={pinned}
        className={`icon-button ${styles.toggle}`}
        disabled={busy || full}
        onClick={() => write(pinned ? withoutPin(pins, pin) : [...pins, pin])}
        title={full ? t('dashboard.pins.full') : name}
        type="button"
      >
        <Icon name="pin" size={14} />
      </button>
      {full ? (
        <span className="sr-only" id={reasonId}>
          {t('dashboard.pins.full')}
        </span>
      ) : null}
    </>
  );
}

/** The toggle of a row whose preferences are still loading: the same button, disabled. */
export function PinTogglePlaceholder() {
  const { t } = useTranslation();
  return (
    <button
      aria-label={t('dashboard.pins.pinPlain')}
      aria-pressed={false}
      className={`icon-button ${styles.toggle}`}
      disabled
      type="button"
    >
      <Icon name="pin" size={14} />
    </button>
  );
}
