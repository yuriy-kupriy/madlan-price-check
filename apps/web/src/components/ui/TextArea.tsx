import { Field } from '@base-ui/react/field';

import s from './ui.module.css';

interface Props {
  label: string;
  maxLength?: number;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  value: string;
}

/** Base UI Field wiring (label ↔ control ids, aria) around a native textarea. */
export function TextArea({ label, maxLength, onChange, placeholder, rows = 3, value }: Props) {
  return (
    <Field.Root className={s.field}>
      <Field.Label className={s.label}>{label}</Field.Label>
      <Field.Control
        value={value}
        className={`${s.control} ${s.textarea}`}
        placeholder={placeholder}
        render={<textarea maxLength={maxLength} rows={rows} />}
        onValueChange={(v) => onChange(String(v))}
      />
    </Field.Root>
  );
}
