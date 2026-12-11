import type { Property } from '@madlan/shared';

import { useCallback } from 'react';

import { useForm } from '@tanstack/react-form';
import { isNil, omitBy } from 'lodash-es';

export type FormState = Property & { text: string };
const EMPTY_FORM: FormState = {
  askingPrice: null,
  cityCode: null,
  neighborhoodId: null,
  rooms: null,
  sizeSqm: null,
  text: '',
};

/** Only the filled fields go to the API; the server treats absent ones as unknown. */
export const toProperty = ({ text: _, ...f }: FormState): Partial<Property> => omitBy(f, isNil);

export type PriceFormApi = ReturnType<typeof usePriceForm>['form'];

export function usePriceForm() {
  const form = useForm({ defaultValues: EMPTY_FORM });
  /** Programmatic prefill (API result, map click); leaves the free text alone. */
  const fill = useCallback(
    (p: Partial<Property>) => {
      for (const k of Object.keys(p) as (keyof Property)[]) {
        const val = p[k];
        if (val !== undefined && form.state.values[k] !== val) form.setFieldValue(k, val);
      }
    },
    [form],
  );
  return { fill, form };
}
