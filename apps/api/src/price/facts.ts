import type { Confidence, Facts, Lang, Level, RoomBucket } from '@madlan/shared';
import { quarterLabel } from '@madlan/shared';

export interface StatRow {
  area_id: number;
  area_type: Level;
  baseline: number;
  high: number;
  low: number;
  quarters: number;
  rooms: RoomBucket;
  window_from: Date | string;
  window_to: Date | string;
}

const MIN_QUARTERS = 2;

export function buildFacts(
  s: StatRow,
  names: { area: string; city: string },
  askingPrice: null | number,
  extra: { sampleCount: number; sampleMedian: null | number; yearChangePct: null | number },
): Facts {
  // Band is at least ±5% of the baseline so a market with two near-identical quarters is not "too precise".
  const low = Math.min(s.low, Math.round(s.baseline * 0.95));
  const high = Math.max(s.high, Math.round(s.baseline * 1.05));
  const verdict =
    askingPrice == null ? 'unknown' : askingPrice < low ? 'below' : askingPrice > high ? 'above' : 'within';
  return {
    areaLevel: s.area_type,
    areaName: names.area,
    askingPrice,
    baseline: s.baseline,
    bucket: s.rooms,
    cityName: names.city,
    confidence: confidenceOf(s),
    diffPct: askingPrice == null ? null : Math.round(((askingPrice - s.baseline) / s.baseline) * 100),
    high,
    low,
    quarters: s.quarters,
    sampleCount: extra.sampleCount,
    sampleMedian: extra.sampleMedian,
    verdict,
    windowFrom: quarterLabel(s.window_from),
    windowTo: quarterLabel(s.window_to),
    yearChangePct: extra.yearChangePct == null ? null : Math.round(extra.yearChangePct * 10) / 10,
  };
}

/** Most specific area with enough published quarters: neighborhood+rooms → city+rooms → city (all rooms). */
export function chooseStat(
  stats: StatRow[],
  neighborhoodId: null | number,
  cityCode: number,
  bucket: RoomBucket,
): null | StatRow {
  const find = (type: Level, id: null | number, rooms: RoomBucket) =>
    stats.find((s) => s.area_type === type && s.area_id === id && s.rooms === rooms && s.quarters >= MIN_QUARTERS);
  return (
    (neighborhoodId != null ? find('neighborhood', neighborhoodId, bucket) : undefined) ??
    find('locality', cityCode, bucket) ??
    find('locality', cityCode, 'all') ??
    null
  );
}

export function confidenceOf(s: StatRow): Confidence {
  const spread = (s.high - s.low) / s.baseline;
  if (s.area_type === 'neighborhood' && s.rooms !== 'all' && s.quarters >= 4 && spread <= 0.25) return 'high';
  if ((s.area_type === 'neighborhood' && s.rooms !== 'all') || (s.rooms !== 'all' && s.quarters >= 6)) return 'medium';
  return 'low';
}

export const fmtMoney = (n: number, lang: Lang) =>
  new Intl.NumberFormat(lang === 'he' ? 'he-IL' : 'en-US', {
    currency: 'ILS',
    maximumFractionDigits: 0,
    style: 'currency',
  }).format(n);
