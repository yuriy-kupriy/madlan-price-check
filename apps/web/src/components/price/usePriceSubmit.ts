import type { CheckRequest, Lang, Property } from '@madlan/shared';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSelector } from '@tanstack/react-form';
import { pickBy } from 'lodash-es';

import { type FlyTarget, type Selection, ZOOM } from '@/components/map/types';
import { usePriceCheck } from '@/hooks/queries';

import { type FormState, type PriceFormApi, toProperty } from './usePriceForm';
import { useTextSync } from './useTextSync';

/** The answer's fields, minus those the user changed while it was on its way. */
const keepEdits = (answer: Property, sent: FormState | null, now: FormState): Partial<Property> =>
  sent ? pickBy(answer, (_, k) => now[k as keyof Property] === sent[k as keyof Property]) : answer;

/** Sends the form to the price check and writes the answer back into it. */
export function usePriceSubmit(
  form: PriceFormApi,
  fill: (p: Partial<Property>) => void,
  onArea: (s: Selection, f: FlyTarget) => void,
) {
  const lang: Lang = useTranslation().i18n.language === 'en' ? 'en' : 'he';
  const sync = useTextSync(form);
  const last = useRef<CheckRequest | null>(null);
  const sentFrom = useRef<FormState | null>(null); // form values when the last check was sent
  // The values Check was refused for; any edit makes a new object, which hides the message.
  const [refused, setRefused] = useState<FormState | null>(null);
  const needLocation = useSelector(form.store, (st) => st.values === refused);

  const check = usePriceCheck((r) => {
    const understood = keepEdits(r.property, sentFrom.current, form.state.values);
    fill(understood); // show what was understood, so the user can correct it
    if (last.current) sync.adopt(last.current, understood);
    // Only a location the user did not change meanwhile moves the map (onArea also fills the form).
    const { cityCode, neighborhoodId } = understood;
    if (r.area && cityCode && neighborhoodId !== undefined) {
      onArea(
        { cityCode, neighborhoodId },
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
    if (last.current && (check.data || check.isPending)) {
      last.current = { ...last.current, lang, property: toProperty(form.state.values) };
      send(last.current);
    }
  }, [lang]);

  const send = (req: CheckRequest) => {
    sentFrom.current = form.state.values;
    check.mutate(req);
  };

  const submit = () => {
    const { property, text } = sync.request(form.state.values);
    if (!text && !property?.cityCode) return setRefused(form.state.values);
    last.current = { lang, property, text };
    send(last.current);
  };

  /** Back to an empty form and no answer. The text box refs clear themselves when the fields empty. */
  const reset = () => {
    form.reset();
    check.reset();
    setRefused(null);
  };

  return { check, needLocation, reset, submit };
}
