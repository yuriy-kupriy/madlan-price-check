const locale = (lang: string) => (lang === 'he' ? 'he-IL' : 'en-US');

export const money = (n: number, lang: string) =>
  new Intl.NumberFormat(locale(lang), { currency: 'ILS', maximumFractionDigits: 0, style: 'currency' }).format(n);

export const compactMoney = (n: number, lang: string) =>
  new Intl.NumberFormat(locale(lang), {
    currency: 'ILS',
    maximumFractionDigits: 2,
    notation: 'compact',
    style: 'currency',
  }).format(n);

export const signedPct = (n: number) => `${n > 0 ? '+' : ''}${n}%`;

/** Pick the display name for the current language, falling back to Hebrew. */
export const placeName = (p: { nameEn: null | string; nameHe: string }, lang: string) =>
  lang === 'en' ? (p.nameEn ?? p.nameHe) : p.nameHe;

export const quarterName = (
  q: { nameEn: null | string; nameHe: null | string; number: number },
  lang: string,
  t: (k: string, o: { n: number }) => string,
) => (lang === 'en' ? q.nameEn : q.nameHe) ?? t('districtNumber', { n: q.number });
