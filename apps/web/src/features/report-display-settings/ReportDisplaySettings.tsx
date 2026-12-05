import type { AnnualReportPreferences } from '@cadran/api-client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { InlineError } from '@/components/ui/inline-error/InlineError';
import { SettingSummary } from '@/components/ui/setting-summary/SettingSummary';
import { Toast } from '@/components/ui/toast/Toast';
import { useSession } from '@/features/auth/useSession';
import { ColumnPickerModal } from '@/features/reports/annual/ColumnPickerModal';
import {
  AnnualRequestError,
  useAnnualReportPreferences,
  useSaveAnnualReportPreferences,
} from '@/features/reports/annual/useAnnualReport';
import { useColumnsSummary } from './useColumnsSummary';
import styles from './ReportDisplaySettings.module.css';

const isStale = (error: unknown) => error instanceof AnnualRequestError && error.status === 409;

/** The columns, goal marks and year-over-year changes of the annual and multi-year reports, shared with their toolbar. */
export function ReportDisplaySettings() {
  const { t } = useTranslation();
  const preferences = useAnnualReportPreferences();
  const save = useSaveAnnualReportPreferences();
  const session = useSession();
  const data = preferences.data ?? null;
  const summary = useColumnsSummary(data);
  // The draft of the picker keeps the version it was opened on, so a change made meanwhile is refused.
  const [editing, setEditing] = useState<AnnualReportPreferences | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const readOnly = session.data !== undefined && session.data.workspace?.role !== 'OWNER';
  const disabled = data === null || save.isPending || preferences.isFetching;

  if (data === null && preferences.isError) {
    return (
      <InlineError
        message={t('reports.annual.preferencesError')}
        onRetry={() => void preferences.refetch()}
      />
    );
  }

  function update(setting: { goalMarks: boolean } | { showChanges: boolean }) {
    if (!data) return;
    setNotice(null);
    save.mutate(
      {
        columns: data.columns,
        incompleteMonths: data.incompleteMonths,
        goalMarks: data.goalMarks,
        ...setting,
        version: data.version,
      },
      {
        onSuccess: () => setNotice(t('settings.interface.saved')),
        onError: (error) => {
          if (isStale(error)) setNotice(t('reports.annual.conflict'));
        },
      },
    );
  }

  return (
    <div aria-busy={data === null || undefined} className={styles.body}>
      <SettingSummary
        actionLabel={t('settings.interface.reports.editColumns')}
        disabled={disabled}
        onEdit={
          readOnly
            ? undefined
            : () => {
                save.reset();
                setEditing(data);
              }
        }
        summary={summary}
      />
      <label className={styles.goalMarks}>
        <input
          checked={data?.goalMarks ?? false}
          disabled={disabled || readOnly}
          onChange={(event) => update({ goalMarks: event.target.checked })}
          type="checkbox"
        />
        <span>{t('reports.annual.picker.goalMarks')}</span>
      </label>
      <label className={styles.goalMarks}>
        <input
          checked={data?.showChanges ?? false}
          disabled={disabled || readOnly}
          onChange={(event) => update({ showChanges: event.target.checked })}
          type="checkbox"
        />
        <span>{t('reports.multiYear.changesToggle')}</span>
      </label>
      {save.isError && !isStale(save.error) ? (
        <InlineError
          message={t(
            save.variables && 'showChanges' in save.variables
              ? 'reports.annual.changesError'
              : 'reports.annual.goalMarksError',
          )}
        />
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
