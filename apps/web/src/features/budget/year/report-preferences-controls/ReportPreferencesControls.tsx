import type { AnnualReportPreferences } from '@cadran/api-client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { Toast } from '@/components/ui/toast/Toast';
import { ColumnPickerModal } from '@/features/reports/annual/ColumnPickerModal';
import {
  AnnualRequestError,
  useAnnualReportPreferences,
  useSaveAnnualReportPreferences,
} from '@/features/reports/annual/useAnnualReport';
import styles from './ReportPreferencesControls.module.css';

type Setting = { goalMarks: boolean } | { showChanges: boolean };

/** Both entry points edit one versioned preference, so a toolbar save cannot open a stale draft. */
export function ReportPreferencesControls({ changes = false }: { changes?: boolean }) {
  const { t } = useTranslation();
  const preferences = useAnnualReportPreferences();
  const save = useSaveAnnualReportPreferences();
  // The draft of the picker keeps the version it was opened on, so a change made meanwhile is refused.
  const [editing, setEditing] = useState<AnnualReportPreferences | null>(null);
  const pickerOpen = editing !== null;
  const [notice, setNotice] = useState<string | null>(null);
  const [attempted, setAttempted] = useState<Setting | null>(null);
  const busy = save.isPending || preferences.isFetching;
  const disabled = !preferences.data || preferences.isError || busy || pickerOpen;
  const failed =
    save.isError && !(save.error instanceof AnnualRequestError && save.error.status === 409);

  function update(setting: Setting) {
    if (!preferences.data || busy || pickerOpen) return;
    setAttempted(setting);
    save.mutate(
      {
        columns: preferences.data.columns,
        incompleteMonths: preferences.data.incompleteMonths,
        goalMarks: preferences.data.goalMarks,
        ...setting,
        version: preferences.data.version,
      },
      {
        onSuccess: () => setAttempted(null),
        onError: (error) => {
          if (error instanceof AnnualRequestError && error.status === 409) {
            setAttempted(null);
            setNotice(t('reports.annual.conflict'));
          }
        },
      },
    );
  }

  return (
    <div className={styles.controls}>
      <div className={styles.buttons}>
        {changes ? (
          <button
            aria-label={t('reports.multiYear.changesToggle')}
            aria-pressed={preferences.data?.showChanges === true}
            className={`icon-ghost ${styles.changes}`}
            disabled={disabled}
            onClick={() => update({ showChanges: preferences.data?.showChanges !== true })}
            title={t('reports.multiYear.changesToggle')}
            type="button"
          >
            <Icon name="chart-line" size={16} />
          </button>
        ) : null}
        <button
          aria-busy={save.isPending || undefined}
          aria-label={t('reports.annual.goalMarksToggle')}
          aria-pressed={preferences.data?.goalMarks === true}
          className="icon-ghost"
          disabled={disabled}
          onClick={() => update({ goalMarks: preferences.data?.goalMarks !== true })}
          title={t('reports.annual.goalMarksToggle')}
          type="button"
        >
          <Icon name="goals" size={16} />
        </button>
        <button
          aria-label={t('reports.annual.columns')}
          className={`icon-ghost ${styles.columns}`}
          disabled={disabled}
          onClick={() => setEditing(preferences.data ?? null)}
          title={t('reports.annual.columns')}
          type="button"
        >
          <Icon name="columns" size={16} />
        </button>
      </div>
      {preferences.isError ? (
        <div className={styles.error} role="alert">
          <p>{t('reports.annual.preferencesError')}</p>
          <button
            className="secondary-action"
            disabled={busy}
            onClick={() => void preferences.refetch()}
            type="button"
          >
            {t('reports.retry')}
          </button>
        </div>
      ) : failed && attempted !== null ? (
        <div className={styles.error} role="alert">
          <p>
            {t(
              'showChanges' in attempted
                ? 'reports.annual.changesError'
                : 'reports.annual.goalMarksError',
            )}
          </p>
          <button
            className="secondary-action"
            disabled={disabled}
            onClick={() => update(attempted)}
            type="button"
          >
            {t('reports.retry')}
          </button>
        </div>
      ) : null}
      {editing ? (
        <ColumnPickerModal
          close={() => setEditing(null)}
          onConflict={() => setNotice(t('reports.annual.conflict'))}
          preferences={editing}
        />
      ) : null}
      {notice ? <Toast onDismiss={() => setNotice(null)}>{notice}</Toast> : null}
    </div>
  );
}
