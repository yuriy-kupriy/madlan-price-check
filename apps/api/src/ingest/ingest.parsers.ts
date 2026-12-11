import { type Level, PROPERTY_LIMITS, ROOM_BUCKETS, type RoomBucket } from '@madlan/shared';

/** Pure parsers for raw snapshots. Unit-tested; no I/O. */

export interface NadlanDoc {
  trends?: {
    indexes?: { priceIncreases?: null | number | string };
    rooms?: {
      graphData?: { month: number; neighborhoodPrice?: number; settlementPrice?: number; year: number }[];
      numRooms: number | string;
    }[];
  };
}

export interface PriceRow {
  id: number;
  price: number;
  quarter: string;
  rooms: RoomBucket;
}

const VALID_BUCKETS = new Set<string>(ROOM_BUCKETS);

/** nadlan graph points are labelled with the quarter's last month (3, 6, 9, 12). */
export const quarterStart = (year: number, month: number) => `${year}-${String(month - 2).padStart(2, '0')}-01`;

/** Sample CSV row → typed values only when the raw string is already unambiguous. No cleaning by design. */
export function parseSampleRow(r: Record<string, string>, cityCodes: Map<string, number>) {
  const city_id = cityCodes.get(r.city) ?? null;
  const rooms = /^\d+(\.5)?$/.test(r.rooms) ? Number(r.rooms) : null;
  const price =
    /^\d+$/.test(r.price_nis) && Number(r.price_nis) >= PROPERTY_LIMITS.askingPrice.min ? Number(r.price_nis) : null;
  const deal_date = /^\d{4}-\d{2}-\d{2}$/.test(r.deal_date) ? r.deal_date : null;
  return { city_id, deal_date, price, rooms };
}

export function pricesFrom(doc: NadlanDoc, type: Level, id: number): PriceRow[] {
  const key = type === 'locality' ? 'settlementPrice' : 'neighborhoodPrice';
  const out: PriceRow[] = [];
  for (const r of doc.trends?.rooms ?? []) {
    const rooms = String(r.numRooms);
    if (!VALID_BUCKETS.has(rooms)) continue;
    for (const g of r.graphData ?? []) {
      const val = g[key];
      if (val != null && val > 0 && [3, 6, 9, 12].includes(g.month))
        out.push({ id, price: Math.round(val), quarter: quarterStart(g.year, g.month), rooms: rooms as RoomBucket });
    }
  }
  return out;
}

/** Nominatim returns Polygon or MultiPolygon; the column is MultiPolygon. */
export function toMultiPolygon(g: null | { coordinates: unknown; type: string }) {
  if (!g) return null;
  if (g.type === 'MultiPolygon') return g;
  if (g.type === 'Polygon') return { coordinates: [g.coordinates], type: 'MultiPolygon' };
  return null;
}

/** nadlan sends the yearly change as a number, a numeric string or null; 0 is a real "no change". */
export function yearChangeFrom(doc: NadlanDoc): null | number {
  const v = doc.trends?.indexes?.priceIncreases;
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
