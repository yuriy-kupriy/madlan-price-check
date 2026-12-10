import { Field } from '@base-ui/react/field';
import { Select } from '@base-ui/react/select';

import { CheckIcon, ChevronIcon } from './icons';

import s from './ui.module.css';

export interface SelectOption {
  label: string;
  value: number;
}
interface Props {
  disabled?: boolean;
  label: string;
  onChange: (v: null | number) => void;
  options: SelectOption[];
  placeholder: string;
  value: null | number;
}

/** Short lists (cities). For long lists use ComboboxField, which can filter. */
export function SelectField({ disabled, label, onChange, options, placeholder, value }: Props) {
  const items = [{ label: placeholder, value: null }, ...options];
  return (
    <Field.Root className={s.field}>
      <Select.Root value={value} disabled={disabled} items={items} onValueChange={(v) => onChange(v as null | number)}>
        <Field.Label className={s.label} nativeLabel={false} render={<div />}>
          {label}
        </Field.Label>
        <Select.Trigger className={`${s.control} ${s.trigger}`}>
          <Select.Value className={s.value} placeholder={placeholder} />
          <Select.Icon className={s.icon}>
            <ChevronIcon />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner className={s.positioner} alignItemWithTrigger={false} sideOffset={4}>
            <Select.Popup className={s.popup}>
              <Select.List>
                {items.map((o) => (
                  <Select.Item key={String(o.value)} value={o.value} className={s.item}>
                    <Select.ItemIndicator className={s.indicator}>
                      <CheckIcon />
                    </Select.ItemIndicator>
                    <Select.ItemText className={s.itemText}>{o.label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </Field.Root>
  );
}
