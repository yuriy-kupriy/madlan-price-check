import type { Lang } from '@madlan/shared';

export const locale = (lang: string) => (lang === 'he' ? 'he-IL' : 'en-US');
const keyOf = (lang: string): Lang => (lang === 'he' ? 'he' : 'en');

const moneyFmt: Record<Lang, Intl.NumberFormat> = {
  en: new Intl.NumberFormat('en-US', { currency: 'ILS', maximumFractionDigits: 0, style: 'currency' }),
  he: new Intl.NumberFormat('he-IL', { currency: 'ILS', maximumFractionDigits: 0, style: 'currency' }),
};
const compactMoneyFmt: Record<Lang, Intl.NumberFormat> = {
  en: new Intl.NumberFormat('en-US', {
    currency: 'ILS',
    maximumFractionDigits: 2,
    notation: 'compact',
    style: 'currency',
  }),
  he: new Intl.NumberFormat('he-IL', {
    currency: 'ILS',
    maximumFractionDigits: 2,
    notation: 'compact',
    style: 'currency',
  }),
};
const collators: Record<Lang, Intl.Collator> = {
  en: new Intl.Collator('en-US'),
  he: new Intl.Collator('he-IL'),
};

export const money = (n: number, lang: string) => moneyFmt[keyOf(lang)].format(n);
export const compactMoney = (n: number, lang: string) => compactMoneyFmt[keyOf(lang)].format(n);
export const collator = (lang: string) => collators[keyOf(lang)];

export const signedPct = (n: number) => `${n > 0 ? '+' : ''}${n}%`;
export const ltr = (s: string) => `\u2066${s}\u2069`;

/** Pick the display name for the current language, falling back to Hebrew. */
export const placeName = (p: { nameEn: null | string; nameHe: string }, lang: string) =>
  lang === 'en' ? (p.nameEn ?? p.nameHe) : p.nameHe;

export const quarterName = (
  q: { nameEn: null | string; nameHe: null | string; number: number },
  lang: string,
  t: (k: string, o: { n: number }) => string,
) => (lang === 'en' ? q.nameEn : q.nameHe) ?? t('districtNumber', { n: q.number });
