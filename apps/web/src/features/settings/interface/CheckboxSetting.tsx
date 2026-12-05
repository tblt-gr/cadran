import styles from './InterfaceSettingsPage.module.css';

interface CheckboxSettingProps {
  checked: boolean;
  disabled: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}

/** One stored on/off display choice. */
export function CheckboxSetting({ checked, disabled, label, onChange }: CheckboxSettingProps) {
  return (
    <label className={styles.checkboxLabel}>
      <input
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      <span>{label}</span>
    </label>
  );
}
