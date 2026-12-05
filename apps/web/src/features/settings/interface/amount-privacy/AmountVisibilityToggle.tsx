import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon/Icon';
import { Toast } from '@/components/ui/toast/Toast';
import { interfaceSaveFailureKey } from '@/features/settings/interface/interfacePreferencesError';
import { useAmountPrivacy } from '@/hooks/use-amount-privacy';
import { useChangeAmountsHidden } from './useAmountsHidden';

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
  const change = useChangeAmountsHidden();
  const [failure, setFailure] = useState<ReturnType<typeof interfaceSaveFailureKey> | null>(null);
  const label = t(hidden ? 'privacy.show' : 'privacy.hide');

  return (
    <>
      <button
        aria-label={label}
        aria-pressed={hidden}
        disabled={disabled}
        className={className ? `icon-ghost ${className}` : 'icon-ghost'}
        onClick={() => {
          setFailure(null);
          change(!hidden).catch((error: unknown) => setFailure(interfaceSaveFailureKey(error)));
        }}
        title={label}
        type="button"
      >
        <Icon name={hidden ? 'eye-off' : 'eye'} size={16} />
      </button>
      {failure ? <Toast onDismiss={() => setFailure(null)}>{t(failure)}</Toast> : null}
    </>
  );
}
