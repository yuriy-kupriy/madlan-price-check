import type { TFunction } from 'i18next';

import type { MetaResponse } from '@madlan/shared';

import { compact } from 'lodash-es';

import { placeName } from '@/lib/format';

import type { FormState } from './usePriceForm';

const enNumber = new Intl.NumberFormat('en-US');

/** The fields as the text box words them. */
export function toSentence(f: FormState, cities: MetaResponse['cities'], t: TFunction, lang: string) {
  const city = cities.find((c) => c.id === f.cityCode);
  const neighborhood = city?.neighborhoods.find((n) => n.id === f.neighborhoodId);
  return compact([
    f.rooms != null && t('sentence.rooms', { n: f.rooms }),
    neighborhood && placeName(neighborhood, lang),
    city && placeName(city, lang),
    f.sizeSqm != null && t('sentence.size', { n: f.sizeSqm }),
    f.askingPrice != null && t('sentence.price', { n: enNumber.format(f.askingPrice) }),
  ]).join(', ');
}
