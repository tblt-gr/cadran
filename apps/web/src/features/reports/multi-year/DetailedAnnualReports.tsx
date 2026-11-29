import type { MultiYearReport } from '@cadran/api-client';
import { useTranslation } from 'react-i18next';
import { AnnualRequestError } from '@/features/reports/annual/useAnnualReport';
import { ContinuousDetailedReport } from './ContinuousDetailedReport';
import { DetailedReportSkeleton } from './DetailedReportSkeleton';
import styles from './DetailedAnnualReports.module.css';
import type { DetailedAnnualReportsResult } from './useDetailedAnnualReports';

interface DetailedAnnualReportsProps {
  detailed: DetailedAnnualReportsResult;
  expanded: boolean;
  showChanges: boolean;
  report: MultiYearReport;
}

/** Reuses annual endpoints, then flattens their server-supplied monthly rows into one chronology. */
export function DetailedAnnualReports({
  detailed,
  expanded,
  report,
  showChanges,
}: DetailedAnnualReportsProps) {
  const { t } = useTranslation();
  const { pending, reports, results } = detailed;

  if (pending) {
    return (
      <DetailedReportSkeleton
        caption={t('reports.multiYear.detailedCaption', { from: report.from, to: report.to })}
        columns={report.columns}
        years={report.years.map((year) => year.year)}
      />
    );
  }

  if (reports === null) {
    return (
      <div className={styles.reports}>
        {report.years.map((year, index) => {
          const result = results[index]!;
          if (result.data) return null;
          const unauthorized =
            result.error instanceof AnnualRequestError && result.error.kind === 'unauthorized';
          return (
            <section className={`card ${styles.state}`} key={year.year} role="alert">
              <h2>{t('reports.annual.caption', { year: year.year })}</h2>
              <p>{unauthorized ? t('reports.unauthorized') : t('reports.error')}</p>
              {!unauthorized ? (
                <button
                  className="secondary-action"
                  onClick={() => void result.refetch()}
                  type="button"
                >
                  {t('reports.retry')}
                </button>
              ) : null}
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <div className={styles.reports}>
      <ContinuousDetailedReport
        annualReports={reports}
        initiallyExpanded={expanded}
        key={String(expanded)}
        report={report}
        showChanges={showChanges}
      />
    </div>
  );
}
