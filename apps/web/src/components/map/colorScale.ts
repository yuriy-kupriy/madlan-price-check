import { sortBy } from 'lodash-es';

// Sequential blue ramp (reference palette steps 250→650), light = cheaper. One hue, light→dark.
export const RAMP = ['#84b9f3', '#519ced', '#257de0', '#1b64be', '#0f4a96'] as const;
export const NO_DATA = '#c2c2c2';

/** Quintile breaks so each color holds roughly the same number of areas. */
export function quantileBreaks(values: number[]): number[] {
  if (!values.length) return [];
  const s = sortBy(values);
  return [0.2, 0.4, 0.6, 0.8].map((q) => s[Math.floor(q * (s.length - 1))]);
}

export const colorFor = (v: null | number, breaks: number[]) => {
  if (v == null) return NO_DATA;
  let i = 0;
  while (i < breaks.length && v > breaks[i]) i++;
  return RAMP[i];
};
