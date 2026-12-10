import { Combobox } from '@base-ui/react/combobox';
import { Field } from '@base-ui/react/field';

import { CheckIcon, ChevronIcon, ClearIcon } from './icons';
import type { SelectOption } from './SelectField';

import s from './ui.module.css';

interface Props {
  clearLabel: string;
  disabled?: boolean;
  emptyText: string;
  label: string;
  onChange: (v: null | number) => void;
  openLabel: string;
  options: SelectOption[];
  placeholder: string;
  value: null | number;
}

/** Filterable picker for long lists (up to ~110 districts in one city). */
export function ComboboxField({
  clearLabel,
  disabled,
  emptyText,
  label,
  onChange,
  openLabel,
  options,
  placeholder,
  value,
}: Props) {
  const selected = options.find((o) => o.value === value) ?? null;
  return (
    <Field.Root className={s.field}>
      <Combobox.Root
        value={selected}
        disabled={disabled}
        isItemEqualToValue={(a: SelectOption, b: SelectOption) => a.value === b.value}
        items={options}
        onValueChange={(o) => onChange((o as null | SelectOption)?.value ?? null)}
      >
        <Field.Label className={s.label}>{label}</Field.Label>
        <Combobox.InputGroup className={s.inputGroup}>
          <Combobox.Input className={s.control} placeholder={placeholder} />
          {selected ? (
            <Combobox.Clear className={s.inputAction} aria-label={clearLabel}>
              <ClearIcon />
            </Combobox.Clear>
          ) : (
            <Combobox.Trigger className={s.inputAction} aria-label={openLabel}>
              <ChevronIcon />
            </Combobox.Trigger>
          )}
        </Combobox.InputGroup>
        <Combobox.Portal>
          <Combobox.Positioner className={s.positioner} sideOffset={4}>
            <Combobox.Popup className={s.popup}>
              <Combobox.Empty className={s.empty}>{emptyText}</Combobox.Empty>
              <Combobox.List>
                {(o: SelectOption) => (
                  <Combobox.Item key={o.value} value={o} className={s.item}>
                    <Combobox.ItemIndicator className={s.indicator}>
                      <CheckIcon />
                    </Combobox.ItemIndicator>
                    <div className={s.itemText}>{o.label}</div>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </Field.Root>
  );
}
