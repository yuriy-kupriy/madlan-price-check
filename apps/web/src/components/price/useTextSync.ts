import type { CheckRequest, Property } from '@madlan/shared';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useSelector } from '@tanstack/react-form';

import { useMeta, useParsedText } from '@/hooks/queries';

import { toSentence } from './toSentence';
import { type FormState, type PriceFormApi, toProperty } from './usePriceForm';

const KEYS = ['cityCode', 'neighborhoodId', 'rooms', 'sizeSqm', 'askingPrice'] as const;
const keyOf = (f: FormState) => KEYS.map((k) => f[k]).join('|');

/**
 * Keeps the text box and the fields in step. Typed text fills the fields; a field changed by hand (or by a
 * map click) rewrites the text from the fields, replacing whatever was typed.
 */
export function useTextSync(form: PriceFormApi) {
  const { i18n, t } = useTranslation();
  const meta = useMeta();
  const v = useSelector(form.store, (st) => st.values);
  const written = useRef(''); // the sentence we put in the box
  const fromText = useRef<Partial<Property>>({}); // field values that came from the user's text
  const lastParse = useRef<Partial<Property>>({});
  const synced = useRef(keyOf(form.state.values)); // field values the box already reflects

  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (v.text === written.current) {
      setTyped('');
      return;
    }
    const id = setTimeout(() => setTyped(v.text.trim()), 400);
    return () => clearTimeout(id);
  }, [v.text]);
  const parsed = useParsedText(typed).data;

  // Text → fields. Only what changed since the last parse, so a manual correction survives further typing.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only apply changes when a new parse arrives
  useEffect(() => {
    if (!parsed || typed !== form.state.values.text.trim()) return; // a late reply for older text
    const prev = lastParse.current;
    lastParse.current = parsed;
    const cityBefore = form.state.values.cityCode;
    for (const k of KEYS) {
      const next = parsed[k] ?? null;
      if (next === (prev[k] ?? null)) continue;
      if (next != null) {
        fromText.current[k] = next;
        form.setFieldValue(k, next);
      } else if (form.state.values[k] === fromText.current[k]) {
        form.setFieldValue(k, null);
      }
    }
    // The server only returns a neighborhood of the city it found, so a new city without one leaves the old one stale.
    if (form.state.values.cityCode !== cityBefore && parsed.neighborhoodId == null)
      form.setFieldValue('neighborhoodId', null);
    synced.current = keyOf(form.state.values);
  }, [parsed]);

  // Fields → text.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-render sentence only when structured fields, locale, or meta change
  useEffect(() => {
    const f = form.state.values;
    const key = keyOf(f);
    // Fields unchanged (language switch, data load): only refresh our own sentence.
    if (key === synced.current && f.text !== written.current) return;
    synced.current = key;
    written.current = toSentence(f, meta.data?.cities ?? [], t, i18n.language);
    lastParse.current = {};
    fromText.current = {};
    form.setFieldValue('text', written.current);
  }, [v.cityCode, v.neighborhoodId, v.rooms, v.sizeSqm, v.askingPrice, i18n.language, meta.data]);

  /**
   * Our own sentence is not sent, so a fields-only search stays off the LLM. With typed text, values
   * that came from it are left out: the server reads them from the current text, not a stale field.
   */
  const request = (values: FormState): Pick<CheckRequest, 'property' | 'text'> => {
    const property = toProperty(values);
    const text = values.text.trim();
    if (!text || values.text === written.current) return { property };
    for (const k of KEYS) if (property[k] === fromText.current[k]) delete property[k];
    return { property, text };
  };

  /** Call after filling the form with a check result: what it read from the text (also by the LLM) keeps the text as is. */
  const adopt = (sent: CheckRequest, read: Partial<Property>) => {
    synced.current = keyOf(form.state.values);
    if (!sent.text) return;
    for (const k of KEYS) {
      const val = read[k];
      if (sent.property?.[k] == null && val != null) fromText.current[k] = val;
    }
  };

  return { adopt, request };
}
