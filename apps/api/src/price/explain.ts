import type { Facts, Lang, Property } from '@madlan/shared';

const MONEY_FMT: Record<Lang, Intl.NumberFormat> = {
  en: new Intl.NumberFormat('en-US', { currency: 'ILS', maximumFractionDigits: 0, style: 'currency' }),
  he: new Intl.NumberFormat('he-IL', { currency: 'ILS', maximumFractionDigits: 0, style: 'currency' }),
};
const fmtMoney = (n: number, lang: Lang) => MONEY_FMT[lang].format(n);
const signedPct = (n: number) => `${n > 0 ? '+' : ''}${n}%`;

const BUCKET = {
  en: { '3': '3-room', '4': '4-room', '5': '5+ room', all: 'all' },
  he: { '3': '3 חדרים', '4': '4 חדרים', '5': '5 חדרים ומעלה', all: 'כל הדירות' },
};
// LRI…PDI isolates keep Latin/number runs like "2024-Q2–2026-Q1" in order inside RTL text.
const ltr = (s: string) => `\u2066${s}\u2069`;
// Added by code, never left to the model: it has dropped this sentence before.
const DISCLAIMER = {
  en: 'These are averages by room count only; size, floor and condition are not accounted for.',
  he: 'הנתונים הם ממוצעים לפי מספר חדרים בלבד ואינם מביאים בחשבון גודל, קומה או מצב הנכס.',
};
const CONF = {
  en: { high: 'high', low: 'low', medium: 'medium' },
  he: { high: 'גבוהה', low: 'נמוכה', medium: 'בינונית' },
};

const checkTextBasics = (text: string, lang: Lang): null | string => {
  if (!text || text.length < 40 || text.length > 1200) return 'length';
  if (lang === 'he' && !/[\u0590-\u05ff]/.test(text)) return 'language';
  return null;
};

/** Every number a valid explanation may contain, in the forms a writer would naturally use. */
export function allowedNumbers(f: Facts, p: Property): number[] {
  const money = [f.baseline, f.low, f.high, f.askingPrice, f.sampleMedian].filter((x): x is number => x != null);
  const out: number[] = [];
  for (const v of money)
    out.push(v, Math.round(v / 1000), +(v / 1e6).toFixed(1), +(v / 1e6).toFixed(2), +(v / 1e6).toFixed(3));
  for (const v of [f.diffPct, f.yearChangePct, f.quarters, f.sampleCount, p.rooms, p.sizeSqm])
    if (v != null) out.push(v, Math.abs(v), Math.round(Math.abs(v)));
  for (const q of [f.windowFrom, f.windowTo]) {
    const [y, n] = q.split('-Q');
    out.push(Number(y), Number(n));
  }
  if (f.bucket !== 'all') out.push(Number(f.bucket));
  return out;
}

/** Deterministic explanation. Used when the LLM is off, slow, failing, or its text fails validation. */
export function templateExplanation(f: Facts, lang: Lang): string {
  const m = (n: number) => fmtMoney(n, lang);
  if (lang === 'he') {
    const where =
      f.areaLevel === 'neighborhood'
        ? `בשכונת ${f.areaName}, ${f.cityName}`
        : `ב${f.cityName} (רמת העיר — אין מספיק נתונים לשכונה)`;
    const parts = [
      `מחיר עסקה ממוצע ל${BUCKET.he[f.bucket]} ${where}: ${m(f.baseline)}, בטווח ${m(f.low)}–${m(f.high)} (${f.quarters} רבעונים, ${ltr(`${f.windowFrom}–${f.windowTo}`)}, מתואם למדד).`,
    ];
    if (f.askingPrice != null && f.diffPct != null) {
      const v = { above: 'מעל הטווח', below: 'מתחת לטווח', unknown: '', within: 'בתוך הטווח' }[f.verdict];
      parts.push(`המחיר המבוקש ${m(f.askingPrice)} ${v} (${ltr(signedPct(f.diffPct))} מהממוצע).`);
    }
    parts.push(`רמת ביטחון: ${CONF.he[f.confidence]}. ${DISCLAIMER.he}`);
    return parts.join(' ');
  }
  const where =
    f.areaLevel === 'neighborhood'
      ? `in ${f.areaName}, ${f.cityName}`
      : `in ${f.cityName} (city level — not enough neighborhood data)`;
  const parts = [
    `Average deal price for ${BUCKET.en[f.bucket]} homes ${where}: ${m(f.baseline)}, range ${m(f.low)}–${m(f.high)} (${f.quarters} quarters, ${f.windowFrom}–${f.windowTo}, index-adjusted).`,
  ];
  if (f.askingPrice != null && f.diffPct != null) {
    const v = { above: 'above the range', below: 'below the range', unknown: '', within: 'within the range' }[
      f.verdict
    ];
    parts.push(`The asking price ${m(f.askingPrice)} is ${v} (${signedPct(f.diffPct)} vs. the average).`);
  }
  parts.push(`Confidence: ${CONF.en[f.confidence]}. ${DISCLAIMER.en}`);
  return parts.join(' ');
}

/**
 * Returns null when the text is acceptable, else the reason it was rejected.
 * The model may rephrase, but it may not introduce a number that the code did not compute.
 */
export function validateExplanation(text: string, f: Facts, p: Property, lang: Lang): null | string {
  const err = checkTextBasics(text, lang);
  if (err) return err;
  const allowed = allowedNumbers(f, p);
  for (const tok of text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []) {
    const x = Number(tok.replace(/,/g, ''));
    if (!allowed.some((a) => Math.abs(a - x) <= (Math.abs(a) < 100 ? 0.006 : Math.abs(a) * 0.001)))
      return `unsupported number ${tok}`;
  }
  return null;
}

/*
 * Slot templates. The model never sees or writes a number: it writes wording with {slots}, and code fills
 * them from Facts. The cache key is the *shape* of the result (level, bucket, verdict, confidence, …), so one
 * model call serves every listing with that shape — the hit rate approaches 100% after warm-up.
 */
const SLOTS = [
  'areaName',
  'cityName',
  'rooms',
  'baseline',
  'low',
  'high',
  'askingPrice',
  'diffPct',
  'quarters',
  'window',
  'yearChangePct',
  'sampleMedian',
  'sampleCount',
] as const;
type Slot = (typeof SLOTS)[number];

// The sample median is city-wide, so it is not comparable with a neighborhood's range.
const hasSample = (f: Facts): f is Facts & { sampleMedian: number } =>
  f.areaLevel === 'locality' && f.sampleMedian != null;

/** Slots whose value exists for this shape; the model is told to use only these. */
export function availableSlots(f: Facts): Slot[] {
  return SLOTS.filter((s) => {
    if (s === 'askingPrice' || s === 'diffPct') return f.askingPrice != null;
    if (s === 'yearChangePct') return f.yearChangePct != null;
    if (s === 'sampleMedian' || s === 'sampleCount') return hasSample(f);
    return true;
  });
}

export function fillTemplate(tpl: string, f: Facts, lang: Lang): string {
  const m = (n: number) => fmtMoney(n, lang);
  const pct = (n: number) => ltr(signedPct(n));
  const v: Record<Slot, string> = {
    areaName: f.areaName,
    askingPrice: f.askingPrice == null ? '' : m(f.askingPrice),
    baseline: m(f.baseline),
    cityName: f.cityName,
    diffPct: f.diffPct == null ? '' : pct(f.diffPct),
    high: m(f.high),
    low: m(f.low),
    quarters: String(f.quarters),
    rooms: BUCKET[lang][f.bucket],
    sampleCount: String(f.sampleCount),
    sampleMedian: f.sampleMedian == null ? '' : m(f.sampleMedian),
    window: ltr(`${f.windowFrom}–${f.windowTo}`),
    yearChangePct: f.yearChangePct == null ? '' : pct(f.yearChangePct),
  };
  return `${tpl.replace(/\{(\w+)\}/g, (_, s: Slot) => v[s] ?? '')} ${DISCLAIMER[lang]}`;
}

export function shapeOf(f: Facts, lang: Lang) {
  return {
    areaLevel: f.areaLevel,
    confidence: f.confidence,
    lang,
    sample: !hasSample(f) ? null : f.sampleMedian > f.high ? 'higher' : f.sampleMedian < f.low ? 'lower' : 'similar',
    verdict: f.verdict,
    yearTrend: f.yearChangePct == null ? null : f.yearChangePct > 1 ? 'up' : f.yearChangePct < -1 ? 'down' : 'flat',
  };
}

/** null when the template is acceptable: no digits at all, only known+available slots, mentions the baseline. */
export function validateTemplate(tpl: string, f: Facts, lang: Lang): null | string {
  const err = checkTextBasics(tpl, lang);
  if (err) return err;
  if (/\d/.test(tpl)) return 'contains digits';
  const ok = new Set<string>(availableSlots(f));
  for (const [, slot] of tpl.matchAll(/\{(\w+)\}/g)) if (!ok.has(slot)) return `unknown slot ${slot}`;
  if (!tpl.includes('{baseline}')) return 'missing baseline';
  return null;
}
