import { normName } from '../common/text';

export interface Parsed {
  askingPrice: null | number;
  cityCode: null | number;
  neighborhoodId: null | number;
  rooms: null | number;
  sizeSqm: null | number;
}
export interface Place {
  cityCode: number;
  id: number;
  nameEn: null | string;
  nameHe: string;
  nameNorm: string;
  type: 'locality' | 'neighborhood';
}

// Everyday spellings that differ from the official CBS names. User input only; the sample CSV is never rewritten.
const CITY_ALIASES: Record<string, number> = {
  'beer sheva': 9000,
  'beit shemesh': 2610,
  givatayim: 6300,
  herzliya: 6400,
  'kfar saba': 6900,
  "modi'in": 1200,
  modiin: 1200,
  'petah tikva': 7900,
  raanana: 8700,
  'rishon lezion': 8300,
  'tel aviv': 5000,
  בש: 9000,
  הרצליה: 6400,
  יפו: 5000,
  מודיעין: 1200,
  פת: 7900,
  'פתח תקוה': 7900,
  ראשון: 8300,
  ראשלצ: 8300,
  תא: 5000,
  'תל אביב': 5000,
};

const PHONE = /(?<![\d,.])(?:\+?972[-\s]?|0)\d{1,2}[-\s]?\d{3}[-\s]?\d{4}(?!\d)/g;
const num = (s: string) => Number(s.replace(/,/g, ''));
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Token-bounded containment, so 'רמת' does not match inside 'רמתיים'. Allows up to two attached
 * Hebrew prefix letters (ו/ה/ב/ל/מ/ש): "ברמת אביב" contains "רמת אביב".
 */
const containsToken = (hay: string, needle: string) =>
  needle.length >= 2 && new RegExp(`(^|\\s)[והבלמש]{0,2}${escapeRe(needle)}(?=\\s|$)`).test(hay);

/**
 * Deterministic extraction from Hebrew or English listing text. Cheap and exact; whatever it cannot
 * find is left null for the LLM step. Never guesses: ambiguous matches are dropped.
 */
export function preparse(text: string, places: Place[]): Parsed {
  // Phone numbers are removed first: their digits otherwise read as a price.
  const t = text.replace(/[״]/g, '"').replace(/[׳]/g, "'").replace(PHONE, ' ');
  const out: Parsed = { askingPrice: null, cityCode: null, neighborhoodId: null, rooms: null, sizeSqm: null };

  const rooms = t.match(/(\d{1,2}(?:\.5)?)\s*(?:חדרים|חד'|חדר|rooms?\b)/i);
  if (rooms) out.rooms = Number(rooms[1]);

  const size = t.match(/(\d{2,4})\s*(?:מ"ר|מטר|מ'ר|sqm\b|m2\b|m²|sq\.?\s?m\b|square)/i);
  if (size) out.sizeSqm = num(size[1]);
  else if (out.rooms != null) {
    // Listing shorthand "4 rooms at Ramat Aviv 98": a bare number that ends a phrase is the size.
    // shortcut: a house number without "street"/"רחוב" reads as size too; size does not affect the verdict.
    const bare = t.match(
      /(?<!(?:floor|building|קומה|בניין)\s*)(?<!(?:street|\bst\.?|רחוב|רח')\s*(?:[^\s,]+\s+){0,3})(?<=^|\s)(\d{2,3})(?=\s*(?:$|\n|;|,(?!\d)|\.(?!\d))|\s+(?:\d|asking|for\b|price|מחיר|מבקש))/i,
    );
    if (bare && Number(bare[1]) >= 30 && Number(bare[1]) <= 400) out.sizeSqm = Number(bare[1]);
  }

  // "3.9 מ'" / "3.9 מיליון" / "3.9M" → millions; "3,900,000 ₪" / "3900000" → shekels.
  const millions = t.match(
    /(\d{1,2}(?:\.\d{1,3})?)\s*(?:מי?ליון|מ'(?!ר|\s+מה)|m\b(?!²|\s+(?:from|away|walk|to the)\b)|mil\b|million)/i,
  );
  const shekels = t.match(/(?:₪\s*)?(?<!\d)(\d{1,3}(?:,\d{3}){2,}|\d{6,9})(?!\d)(?:\s*(?:₪|ש"ח|שח|nis|ils))?/i);
  // Under 30 only: "98 מ'" is meters, not 98 million.
  if (millions && Number(millions[1]) < 30) out.askingPrice = Math.round(Number(millions[1]) * 1_000_000);
  else if (shekels) out.askingPrice = num(shekels[1]);

  const norm = normName(t.replace(/[^\p{L}\p{N}\s"'-]/gu, ' ')); // punctuation → spaces, keep gershayim for normName
  const cities = places.filter((p) => p.type === 'locality');
  const cityHits = new Set<number>();
  for (const c of cities) {
    if (containsToken(norm, c.nameNorm) || (c.nameEn && containsToken(norm, normName(c.nameEn)))) cityHits.add(c.id);
  }
  for (const [alias, code] of Object.entries(CITY_ALIASES))
    if (containsToken(norm, normName(alias))) cityHits.add(code);
  if (cityHits.size === 1) out.cityCode = [...cityHits][0];

  // With no city in the text, a neighborhood found in exactly one city names the city too.
  if (cityHits.size <= 1) {
    const hits = places
      .filter(
        (p) =>
          p.type === 'neighborhood' &&
          p.nameNorm.length >= (out.cityCode ? 3 : 4) &&
          (!out.cityCode || p.cityCode === out.cityCode),
      )
      .filter((p) => containsToken(norm, p.nameNorm) || (p.nameEn && containsToken(norm, normName(p.nameEn))))
      .sort((a, b) => b.nameNorm.length - a.nameNorm.length);
    // Longest match wins ("רמת אביב ג" over "רמת אביב"); a tie between different names or cities is ambiguous.
    if (hits.length && (hits.length === 1 || hits[0].nameNorm.length > hits[1].nameNorm.length)) {
      out.neighborhoodId = hits[0].id;
      out.cityCode = hits[0].cityCode;
    }
  }
  return out;
}
