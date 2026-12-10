import { Field } from '@base-ui/react/field';
import { NumberField } from '@base-ui/react/number-field';

import s from './ui.module.css';

interface Props {
  label: string;
  locale: string;
  max?: number;
  min?: number;
  onChange: (v: null | number) => void;
  step?: number;
  value: null | number;
}

/** Locale-aware number input: "3,900,000" displays grouped but the value stays a number. */
export function NumberInput({ label, locale, max, min, onChange, step, value }: Props) {
  return (
    <Field.Root className={s.field}>
      <Field.Label className={s.label}>{label}</Field.Label>
      <NumberField.Root
        value={value}
        locale={locale}
        max={max}
        min={min}
        step={step}
        onValueChange={(v) => onChange(v)}
      >
        <NumberField.Input className={s.control} />
      </NumberField.Root>
    </Field.Root>
  );
}
