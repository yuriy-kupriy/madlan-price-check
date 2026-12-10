import type { CheckRequest, Lang, Property } from '@madlan/shared';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSelector } from '@tanstack/react-form';

import { type FlyTarget, type Selection, ZOOM } from '@/components/map/types';
import { usePriceCheck } from '@/hooks/queries';

import { type FormState, type PriceFormApi, toProperty } from './usePriceForm';
import { useTextSync } from './useTextSync';

/** Sends the form to the price check and writes the answer back into it. */
export function usePriceSubmit(
  form: PriceFormApi,
  fill: (p: Partial<Property>) => void,
  onArea: (s: Selection, f: FlyTarget) => void,
) {
  const lang: Lang = useTranslation().i18n.language === 'en' ? 'en' : 'he';
  const sync = useTextSync(form);
  const last = useRef<CheckRequest | null>(null);
  // The values Check was refused for; any edit makes a new object, which hides the message.
  const [refused, setRefused] = useState<FormState | null>(null);
  const needLocation = useSelector(form.store, (st) => st.values === refused);

  const check = usePriceCheck((r) => {
    fill(r.property); // show what was understood, so the user can correct it
    if (last.current) sync.adopt(last.current, r.property);
    if (r.area && r.property.cityCode) {
      onArea(
        { cityCode: r.property.cityCode, neighborhoodId: r.property.neighborhoodId },
        {
          key: Date.now(),
          lat: r.area.lat,
          lon: r.area.lon,
          zoom: r.area.type === 'neighborhood' ? ZOOM.neighborhood : ZOOM.city,
        },
      );
    }
  });

  // Language switch → re-run the last check (from the parsed form) so the explanation matches the UI.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only re-run when language changes
  useEffect(() => {
    if (last.current && check.data) {
      last.current = { ...last.current, lang, property: toProperty(form.state.values) };
      check.mutate(last.current);
    }
  }, [lang]);

  const submit = () => {
    const { property, text } = sync.request(form.state.values);
    if (!text && !property?.cityCode) return setRefused(form.state.values);
    last.current = { lang, property, text };
    check.mutate(last.current);
  };

  /** Back to an empty form and no answer. The text box refs clear themselves when the fields empty. */
  const reset = () => {
    form.reset();
    check.reset();
    setRefused(null);
  };

  return { check, needLocation, reset, submit };
}
