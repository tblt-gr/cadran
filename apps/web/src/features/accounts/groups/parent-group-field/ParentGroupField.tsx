import type { AccountGroup } from '@cadran/api-client';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { listAllAccountGroups } from '@/features/accounts/groups/listAllAccountGroups';
import { FormField } from '@/components/ui/form-layout/FormField';

interface ParentGroupFieldProps {
  currentId?: string;
  onChange: (parentId: string, parent: AccountGroup | null) => void;
  value: string;
}

export function ParentGroupField({ currentId, onChange, value }: ParentGroupFieldProps) {
  const { t } = useTranslation();
  const candidates = useQuery({
    queryKey: ['account-group-parent-candidates'],
    queryFn: ({ signal }) => listAllAccountGroups(false, signal, true),
  });
  const parents = (candidates.data ?? []).filter((group) => group.id !== currentId);
  const loading = undefined === candidates.data && !candidates.isError;

  return (
    <FormField
      error={
        candidates.isError ? (
          <span role="alert">{t('accountGroups.form.parentsError')}</span>
        ) : undefined
      }
      hint={
        loading ? <span role="status">{t('accountGroups.form.parentsLoading')}</span> : undefined
      }
      label={t('accountGroups.fields.parent')}
    >
      {({ fieldId, describedBy }) => (
        <select
          aria-describedby={describedBy}
          disabled={loading || candidates.isError}
          id={fieldId}
          onChange={(event) =>
            onChange(
              event.target.value,
              parents.find((parent) => parent.id === event.target.value) ?? null,
            )
          }
          value={value}
        >
          <option value="">{t('accountGroups.form.noParent')}</option>
          {parents.map((parent) => (
            <option key={parent.id} value={parent.id}>
              {parent.label}
            </option>
          ))}
        </select>
      )}
    </FormField>
  );
}
