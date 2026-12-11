/** Zero-dependency formatting and validation constants shared by API and web (safe to import without pulling zod). */

export const PROPERTY_KEYS = ['cityCode', 'neighborhoodId', 'rooms', 'sizeSqm', 'askingPrice'] as const;

export const PROPERTY_LIMITS = {
  askingPrice: { max: 300_000_000, min: 100_000 },
  rooms: { max: 15, min: 1 },
  sizeSqm: { max: 2000, min: 15 },
  textMax: 2000,
} as const;

export const locale = (lang: string) => (lang === 'he' ? 'he-IL' : 'en-US');
const keyOf = (lang: string) => (lang === 'he' ? 'he' : 'en');

const moneyFmt = {
  en: new Intl.NumberFormat('en-US', { currency: 'ILS', maximumFractionDigits: 0, style: 'currency' }),
  he: new Intl.NumberFormat('he-IL', { currency: 'ILS', maximumFractionDigits: 0, style: 'currency' }),
};
const compactMoneyFmt = {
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
const collators = {
  en: new Intl.Collator('en-US'),
  he: new Intl.Collator('he-IL'),
};

export const money = (n: number, lang: string) => moneyFmt[keyOf(lang)].format(n);
export const compactMoney = (n: number, lang: string) => compactMoneyFmt[keyOf(lang)].format(n);
export const collator = (lang: string) => collators[keyOf(lang)];

export const signedPct = (n: number) => `${n > 0 ? '+' : ''}${n}%`;
// LRI…PDI isolates keep Latin/number runs like "2024-Q2–2026-Q1" or "+15%" in order inside RTL text.
export const ltr = (s: string) => `\u2066${s}\u2069`;

/** Pick the display name for the current language, falling back to Hebrew. */
export const placeName = (p: { nameEn: null | string; nameHe: string }, lang: string) =>
  lang === 'en' ? (p.nameEn ?? p.nameHe) : p.nameHe;

export const quarterLabel = (d: Date | string) => {
  const dt = typeof d === 'string' ? new Date(d) : d;
  return `${dt.getUTCFullYear()}-Q${Math.floor(dt.getUTCMonth() / 3) + 1}`;
};
