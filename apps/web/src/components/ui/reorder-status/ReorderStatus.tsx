import styles from './ReorderStatus.module.css';

interface ReorderStatusProps {
  /** Announcement of the last saved move, or null when nothing was moved. */
  announcement: string | null;
  failureMessage: string | null;
  retryLabel: string;
  reloadLabel: string;
  /** Absent when the last move cannot be replayed. */
  onRetry: (() => void) | null;
  onReload: () => void;
}

/** Polite announcement of a saved move and the recovery actions of a refused one. */
export function ReorderStatus({
  announcement,
  failureMessage,
  retryLabel,
  reloadLabel,
  onRetry,
  onReload,
}: ReorderStatusProps) {
  return (
    <>
      <p aria-live="polite" className="sr-only" role="status">
        {announcement}
      </p>
      {failureMessage === null ? null : (
        <p className={styles.alert} role="alert">
          {failureMessage}{' '}
          {onRetry ? (
            <>
              <button className="secondary-action" onClick={onRetry} type="button">
                {retryLabel}
              </button>{' '}
            </>
          ) : null}
          <button className="secondary-action" onClick={onReload} type="button">
            {reloadLabel}
          </button>
        </p>
      )}
    </>
  );
}
