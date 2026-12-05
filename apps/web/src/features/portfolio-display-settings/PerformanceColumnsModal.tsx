import type { InterfacePreferences } from '@cadran/api-client';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import { Modal } from '@/components/ui/modal/Modal';
import {
  columnsPatch,
  shownColumns,
} from '@/features/portfolio/performance/performance-tab/performance-columns/performanceColumnChoice';
import { PerformanceColumnsForm } from '@/features/portfolio/performance/performance-tab/performance-columns/PerformanceColumnsForm';
import { ProblemError } from '@/lib/apiRequest';

interface PerformanceColumnsModalProps {
  account: { id: string; label: string };
  /** Every existing account, when known: the save prunes the entries of the others. */
  accountIds?: readonly string[];
  columns?: readonly string[];
  close: () => void;
  onChange: (
    patch: (current: InterfacePreferences) => Pick<InterfacePreferences, 'performanceColumns'>,
  ) => Promise<void>;
}

export function PerformanceColumnsModal({
  account,
  accountIds,
  columns,
  close,
  onChange,
}: PerformanceColumnsModalProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(() => shownColumns(columns));
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<'stale' | 'saveError' | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setFailure(null);
    onChange(columnsPatch(account.id, selected, accountIds)).then(close, (error: unknown) => {
      setPending(false);
      setFailure(error instanceof ProblemError && error.status === 409 ? 'stale' : 'saveError');
    });
  }

  return (
    <Modal
      close={close}
      intent="settings"
      title={t('settings.interface.portfolio.modalTitle', { account: account.label })}
    >
      <ModalForm onSubmit={submit}>
        {failure ? <p role="alert">{t(`settings.interface.${failure}`)}</p> : null}
        <PerformanceColumnsForm onChange={setSelected} selected={selected} />
        <ModalActions>
          <button className="secondary-action" onClick={close} type="button">
            {t('actions.cancel')}
          </button>
          <button className="primary-action" disabled={pending} type="submit">
            {t('settings.interface.portfolio.save')}
          </button>
        </ModalActions>
      </ModalForm>
    </Modal>
  );
}
