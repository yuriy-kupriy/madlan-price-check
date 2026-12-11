import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parse } from 'csv-parse/sync';
import { describe, expect, it } from 'vitest';

import { normName } from '../common/text';
import { parseSampleRow, pricesFrom, quarterStart, toMultiPolygon, yearChangeFrom } from './ingest.parsers';

describe('ingest parsers', () => {
  it('maps nadlan quarter-end months to quarter start dates', () => {
    expect(quarterStart(2026, 3)).toBe('2026-01-01');
    expect(quarterStart(2025, 12)).toBe('2025-10-01');
  });

  it('extracts only positive prices for known room buckets', () => {
    const doc = {
      trends: {
        rooms: [
          {
            graphData: [
              { month: 9, neighborhoodPrice: 3_000_000, year: 2025 },
              { month: 6, neighborhoodPrice: null, year: 2025 },
            ],
            numRooms: 4,
          },
          { graphData: [{ month: 9, neighborhoodPrice: 1_000_000, year: 2025 }], numRooms: 2 },
        ],
      },
    };
    expect(pricesFrom(doc, 'neighborhood', 1)).toEqual([
      { id: 1, price: 3_000_000, quarter: '2025-07-01', rooms: '4' },
    ]);
  });

  it('reads the yearly change, keeping a real 0% and treating absent values as unknown', () => {
    const doc = (priceIncreases: unknown) => ({ trends: { indexes: { priceIncreases } } });
    expect(yearChangeFrom(doc(0))).toBe(0);
    expect(yearChangeFrom(doc(2.5))).toBe(2.5);
    expect(yearChangeFrom(doc('-7.59'))).toBe(-7.59);
    expect(yearChangeFrom(doc(null))).toBeNull();
    expect(yearChangeFrom(doc(''))).toBeNull();
    expect(yearChangeFrom(doc('n/a'))).toBeNull();
    expect(yearChangeFrom({})).toBeNull();
  });

  it('types sample rows only when raw values are unambiguous', () => {
    const codes = new Map([['חולון', 6600]]);
    const ok = parseSampleRow({ city: 'חולון', deal_date: '2024-10-15', price_nis: '2101000', rooms: '3.5' }, codes);
    expect(ok).toEqual({ city_id: 6600, deal_date: '2024-10-15', price: 2101000, rooms: 3.5 });
    const dirty = parseSampleRow(
      { city: 'חולון ', deal_date: '15/06/2025', price_nis: '₪2,101,000', rooms: '4 חדרים' },
      codes,
    );
    expect(dirty).toEqual({ city_id: null, deal_date: null, price: null, rooms: null });
    expect(
      parseSampleRow({ city: 'חולון', deal_date: '2024-01-01', price_nis: '18000', rooms: '3' }, codes).price,
    ).toBeNull();
  });

  it('reads quoted sample fields the way ingest does (csv-parse)', () => {
    expect(parse('a,b\n1,"הפלמ""ח"\n2,"4,331,000"\n', { columns: true })).toEqual([
      { a: '1', b: 'הפלמ"ח' },
      { a: '2', b: '4,331,000' },
    ]);
  });

  it('wraps Nominatim polygons as MultiPolygon and drops points', () => {
    expect(
      toMultiPolygon({
        coordinates: [
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
          ],
        ],
        type: 'Polygon',
      }),
    ).toEqual({
      coordinates: [
        [
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
          ],
        ],
      ],
      type: 'MultiPolygon',
    });
    expect(toMultiPolygon({ coordinates: [0, 0], type: 'Point' })).toBeNull();
  });

  it('normalizes Hebrew names for matching', () => {
    expect(normName(' גבעת  רמב"ם ')).toBe('גבעת רמבם');
    expect(normName('מודיעין-מכבים-רעות')).toBe(normName('מודיעין מכבים רעות'));
  });
});

describe('quarter names', () => {
  const raw = (f: string) => JSON.parse(readFileSync(join(__dirname, '../../../../data/raw', f), 'utf8'));
  it('names every CBS quarter', () => {
    const names = raw('quarter-names.json');
    const missing = new Set<string>(
      raw('cbs-quarters.json')
        .features.map((f: any) => [f.properties.SEMEL_YISHUV, f.properties.ROVA])
        .filter(([c, n]: number[]) => !names[c]?.[n])
        .map((k: number[]) => k.join(':')),
    );
    expect([...missing]).toEqual(['3000:3']); // no neighborhood falls inside it, so it shows as "District 3"
  });
});
