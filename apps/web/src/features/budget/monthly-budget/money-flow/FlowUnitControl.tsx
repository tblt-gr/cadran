import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@/components/ui/segmented-control/SegmentedControl';
import type { FlowUnit } from './flowPresentation';

interface FlowUnitControlProps {
  disabled?: boolean;
  onChange: (unit: FlowUnit) => void;
  value: FlowUnit;
}

/** "€ | %": whether the node titles show amounts or shares of the income. */
export function FlowUnitControl({ disabled, onChange, value }: FlowUnitControlProps) {
  const { t } = useTranslation();

  return (
    <SegmentedControl
      disabled={disabled}
      label={t('budget.monthly.flow.unit')}
      onChange={onChange}
      options={[
        { value: 'AMOUNT', label: '€', ariaLabel: t('budget.monthly.flow.unitAmount') },
        { value: 'PERCENT', label: '%', ariaLabel: t('budget.monthly.flow.unitPercent') },
      ]}
      value={value}
    />
  );
}
