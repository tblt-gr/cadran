import { ModalForm } from '@/components/ui/form-layout/ModalForm';
import { FormGrid } from '@/components/ui/form-layout/FormGrid';
import { ModalActions } from '@/components/ui/form-layout/ModalActions';
import { FormField } from '@/components/ui/form-layout/FormField';
import type {
  AccountGroup,
  CreateAccountGroupRequest,
  UpdateAccountGroupRequest,
} from '@cadran/api-client';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { GroupErrorKind } from '@/features/accounts/groups/groupError';
import { ParentGroupField } from '@/features/accounts/groups/parent-group-field/ParentGroupField';
import {
  GroupColorField,
  type GroupColorChange,
} from '@/features/accounts/groups/group-color-field/GroupColorField';
import styles from './GroupForm.module.css';

interface GroupFormProps {
  group?: AccountGroup;
  pending: boolean;
  submitError: GroupErrorKind | null;
  limitReached?: boolean;
  onCancel: () => void;
  onSubmit: (body: CreateAccountGroupRequest | UpdateAccountGroupRequest) => void;
}

export function GroupForm({ group, pending, submitError, limitReached, onSubmit }: GroupFormProps) {
  const { t } = useTranslation();
  const [colorChoice, setColorChoice] = useState<GroupColorChange>({
    mode: group?.colorMode ?? 'AUTO',
    color: group?.color ?? null,
  });
  const [parentColor, setParentColor] = useState(group?.parentResolvedColor ?? null);
  const [label, setLabel] = useState(group?.label ?? '');
  const [parentId, setParentId] = useState(group?.parentId ?? '');
  const [showErrors, setShowErrors] = useState(false);

  const root = parentId === '';
  const parentUnchanged = group !== undefined && parentId === (group.parentId ?? '');
  // The shade depends on a slot only the server assigns: it is known solely for a group that keeps its parent.
  const swatches = {
    AUTO: group && parentUnchanged ? group.defaultColor : null,
    PARENT: parentColor,
  };
  // A group that becomes a root cannot keep inheriting from a parent.
  const colorMode = root && colorChoice.mode === 'PARENT' ? 'AUTO' : colorChoice.mode;

  function changeParent(id: string, parent: AccountGroup | null) {
    setParentId(id);
    setParentColor(parent?.resolvedColor ?? null);
  }

  const cleanLabel = label.trim();
  const labelInvalid = cleanLabel.length < 1 || [...cleanLabel].length > 80;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (labelInvalid) {
      setShowErrors(true);
      return;
    }

    const common = {
      label: cleanLabel,
      colorMode,
      color: colorMode === 'CUSTOM' ? colorChoice.color : null,
      parentId: parentId === '' ? null : parentId,
    };

    onSubmit(group ? { ...common, version: group.version } : common);
  }

  return (
    <ModalForm className={styles.form} noValidate onSubmit={submit}>
      {submitError ? (
        <p className="form-alert" role="alert">
          {t(`accountGroups.errors.${limitReached ? 'limitReached' : submitError}`)}
        </p>
      ) : null}

      <FormGrid className={styles.fields}>
        <FormField
          error={showErrors && labelInvalid ? t('accountGroups.validation.label') : undefined}
          label={t('accountGroups.fields.label')}
        >
          {({ fieldId, describedBy }) => (
            <input
              aria-describedby={describedBy}
              aria-invalid={showErrors && labelInvalid}
              id={fieldId}
              maxLength={80}
              onChange={(event) => setLabel(event.target.value)}
              value={label}
            />
          )}
        </FormField>

        <GroupColorField
          color={colorChoice.color}
          customStart={group?.resolvedColor}
          disabled={pending}
          invalid={submitError === 'color'}
          mode={colorMode}
          onChange={setColorChoice}
          root={root}
          swatches={swatches}
        />

        <ParentGroupField currentId={group?.id} onChange={changeParent} value={parentId} />
      </FormGrid>

      <ModalActions>
        <button className="primary-action" disabled={pending} type="submit">
          {t(pending ? 'accountGroups.form.saving' : 'accountGroups.form.save')}
        </button>
      </ModalActions>
    </ModalForm>
  );
}
