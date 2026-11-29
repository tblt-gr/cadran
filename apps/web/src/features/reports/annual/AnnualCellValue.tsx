import { useTranslation } from 'react-i18next';
import { EmptyValue } from '@/components/ui/empty-value/EmptyValue';
import { handleClientNavigation } from '@/hooks/use-client-navigation';
import { formatAnnualValue } from './annualFormat';

interface AnnualCellValueProps {
  assetCode: string | null;
  /** Source of the figure; omitted for aggregates, which open their own explanation. */
  href?: string;
  kind: 'FLOW' | 'STOCK' | 'RATE';
  /** False in a data table, where a missing value also names its reason in a tooltip. */
  quiet?: boolean;
  reason: string | null;
  value: string | null;
}

/** Formats one exact backend value; a missing value shows a dash and keeps its reason as hidden text. */
export function AnnualCellValue({
  assetCode,
  href,
  kind,
  quiet = true,
  reason,
  value,
}: AnnualCellValueProps) {
  const { t, i18n } = useTranslation();
  if (value === null) {
    return (
      <EmptyValue
        quiet={quiet}
        label={t('reports.annual.notCalculable')}
        reason={reason ? t(`reports.annual.reasons.${reason}`, { defaultValue: reason }) : null}
      />
    );
  }
  const text = formatAnnualValue(value, kind, assetCode, i18n.language);

  if (href === undefined) return <span>{text}</span>;

  return (
    <a href={href} onClick={(event) => handleClientNavigation(event, href)}>
      {text}
    </a>
  );
}
