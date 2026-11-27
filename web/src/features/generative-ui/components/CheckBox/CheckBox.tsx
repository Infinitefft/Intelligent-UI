import styles from './CheckBox.module.css';

interface CheckboxProps {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export function CheckBox({
  label,
  checked,
  onCheckedChange,
}: CheckboxProps) {
  return (
    <label className={styles.option}>
      <input
        className={styles.input}
        type="checkbox"
        checked={checked}
        onChange={(event) => {
          onCheckedChange(event.currentTarget.checked);
        }}
      />
      <span className={styles.label}>{label}</span>
    </label>
  );
}
