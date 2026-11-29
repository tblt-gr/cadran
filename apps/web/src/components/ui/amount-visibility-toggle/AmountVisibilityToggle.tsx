import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { useAmountPrivacy } from '@/hooks/use-amount-privacy';
import { setAmountsHidden } from '@/lib/amountPrivacy';

/** Eye button that hides or shows every amount of the application. */
export function AmountVisibilityToggle({
  className,
  disabled,
}: {
  className?: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const hidden = useAmountPrivacy();
  const label = t(hidden ? 'privacy.show' : 'privacy.hide');

  return (
    <button
      aria-label={label}
      aria-pressed={hidden}
      disabled={disabled}
      className={className ? `icon-ghost ${className}` : 'icon-ghost'}
      onClick={() => setAmountsHidden(!hidden)}
      title={label}
      type="button"
    >
      <Icon name={hidden ? 'eye-off' : 'eye'} size={16} />
    </button>
  );
}
