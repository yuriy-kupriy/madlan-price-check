import type { Level, Property } from '@madlan/shared';

import { normName } from '../common/text';

export interface Place {
  cityCode: number;
  id: number;
  nameEn: null | string;
  nameHe: string;
  nameNorm: string;
  type: Level;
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
const HE_PREFIX = new Set(['ב', 'ה', 'ו', 'ל', 'מ', 'ש']);
const num = (s: string) => Number(s.replace(/,/g, ''));

interface TokenEntry<T> {
  item: T;
  rest: string[];
}
type TokenIndex<T> = Map<string, TokenEntry<T>[]>;

function addPhrase<T>(index: TokenIndex<T>, needle: string, item: T) {
  if (needle.length < 2) return;
  const [first, ...rest] = needle.split(' ');
  const list = index.get(first);
  if (list) list.push({ item, rest });
  else index.set(first, [{ item, rest }]);
}

/**
 * Token-bounded containment, so 'רמת' does not match inside 'רמתיים'. Allows up to two attached
 * Hebrew prefix letters (ו/ה/ב/ל/מ/ש): "ברמת אביב" contains "רמת אביב".
 */
function findMatches<T>(tokens: string[], index: TokenIndex<T>): Set<T> {
  const hits = new Set<T>();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const candidates = [t];
    if (HE_PREFIX.has(t[0])) {
      candidates.push(t.slice(1));
      if (HE_PREFIX.has(t[1])) candidates.push(t.slice(2));
    }
    for (const c of candidates) {
      const entries = index.get(c);
      if (!entries) continue;
      for (const { item, rest } of entries) {
        if (rest.every((w, j) => tokens[i + 1 + j] === w)) hits.add(item);
      }
    }
  }
  return hits;
}

const ALIAS_INDEX: TokenIndex<number> = new Map();
for (const [alias, code] of Object.entries(CITY_ALIASES)) addPhrase(ALIAS_INDEX, normName(alias), code);

const placeIndexes = new WeakMap<Place[], { cities: TokenIndex<number>; neighborhoods: TokenIndex<Place> }>();
/**
 * Deterministic extraction from Hebrew or English listing text. Cheap and exact; whatever it cannot
 * find is left null for the LLM step. Never guesses: ambiguous matches are dropped.
 */
export function preparse(text: string, places: Place[]): Property {
  // Phone numbers are removed first: their digits otherwise read as a price.
  const t = text.replace(/[״]/g, '"').replace(/[׳]/g, "'").replace(PHONE, ' ');
  const out: Property = { askingPrice: null, cityCode: null, neighborhoodId: null, rooms: null, sizeSqm: null };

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
  if (!norm) return out;
  const tokens = norm.split(' ');
  const { cities, neighborhoods } = indexFor(places);
  const cityHits = new Set([...findMatches(tokens, cities), ...findMatches(tokens, ALIAS_INDEX)]);
  if (cityHits.size === 1) out.cityCode = [...cityHits][0];

  // With no city in the text, a neighborhood found in exactly one city names the city too.
  if (cityHits.size <= 1) {
    const minLen = out.cityCode ? 3 : 4;
    const hits = [...findMatches(tokens, neighborhoods)]
      .filter((p) => p.nameNorm.length >= minLen && (!out.cityCode || p.cityCode === out.cityCode))
      .sort((a, b) => b.nameNorm.length - a.nameNorm.length);
    // Longest match wins ("רמת אביב ג" over "רמת אביב"); a tie between different names or cities is ambiguous.
    if (hits.length && (hits.length === 1 || hits[0].nameNorm.length > hits[1].nameNorm.length)) {
      out.neighborhoodId = hits[0].id;
      out.cityCode = hits[0].cityCode;
    }
  }
  return out;
}

function indexFor(places: Place[]) {
  let cached = placeIndexes.get(places);
  if (!cached) {
    const cities: TokenIndex<number> = new Map();
    const neighborhoods: TokenIndex<Place> = new Map();
    for (const p of places) {
      if (p.type === 'locality') {
        addPhrase(cities, p.nameNorm, p.id);
        if (p.nameEn) addPhrase(cities, normName(p.nameEn), p.id);
      } else {
        addPhrase(neighborhoods, p.nameNorm, p);
        if (p.nameEn) addPhrase(neighborhoods, normName(p.nameEn), p);
      }
    }
    cached = { cities, neighborhoods };
    placeIndexes.set(places, cached);
  }
  return cached;
}
