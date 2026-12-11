export {
  collator,
  compactMoney,
  locale,
  ltr,
  money,
  placeName,
  quarterLabel,
  signedPct,
} from '@madlan/shared/format';

export const quarterName = (
  q: { nameEn: null | string; nameHe: null | string; number: number },
  lang: string,
  t: (k: string, o: { n: number }) => string,
) => (lang === 'en' ? q.nameEn : q.nameHe) ?? t('districtNumber', { n: q.number });
