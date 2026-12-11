import { Inject, Injectable } from '@nestjs/common';

import { Pool, PoolClient } from 'pg';

import { PG } from '../database/database.constants';
import type { parseSampleRow, PriceRow, toMultiPolygon } from './ingest.parsers';

export interface NewArea {
  cityId: number;
  id: number;
  nameEn: null | string;
  nameHe: string;
  nameNorm: string;
  sourceVersion: string;
  x: number;
  y: number;
  yearChangePct: null | number;
}

@Injectable()
export class IngestRepository {
  constructor(@Inject(PG) private readonly db: Pool) {}

  async counts() {
    const { rows } = await this.db.query(
      `SELECT (SELECT count(*)::int FROM area_prices) prices, (SELECT count(*)::int FROM area_stats) stats,
        (SELECT count(*)::int FROM areas WHERE type = 'neighborhood' AND name_en IS NOT NULL) with_english,
        (SELECT count(*)::int FROM areas WHERE boundary IS NOT NULL) with_boundary,
        (SELECT count(*)::int FROM sample_deals WHERE parsed) "sampleParsed"`,
    );
    return rows[0];
  }

  async hasData(): Promise<boolean> {
    return (await this.db.query('SELECT EXISTS (SELECT 1 FROM quarters) AS p')).rows[0].p;
  }

  /** Empties the derived tables and refills them via `fill`, in one transaction. */
  async rebuild<T>(fill: (writer: IngestWriter) => Promise<T>): Promise<T> {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      await c.query('TRUNCATE sample_deals, area_prices, price_index, areas, quarters CASCADE');
      const result = await fill(new IngestWriter(c));
      await c.query('REFRESH MATERIALIZED VIEW area_stats');
      await c.query('COMMIT');
      return result;
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
}

/** The writes of one rebuild, all on the transaction's connection. */
export class IngestWriter {
  constructor(private readonly c: PoolClient) {}

  /** Same (or close) Hebrew name within 3 km. */
  async fillEnglishNames(places: { en: string; heNorm: string; lat: number; lon: number }[]) {
    await this.c.query(`CREATE TEMP TABLE osm (he_norm text, en text, geom geometry(Point,4326)) ON COMMIT DROP`);
    await this.c.query(
      `INSERT INTO osm SELECT h, e, ST_SetSRID(ST_MakePoint(lon, lat), 4326)
       FROM unnest($1::text[], $2::text[], $3::float8[], $4::float8[]) AS t(h, e, lon, lat)`,
      [places.map((p) => p.heNorm), places.map((p) => p.en), places.map((p) => p.lon), places.map((p) => p.lat)],
    );
    await this.c.query(
      `UPDATE areas n SET name_en = (
         SELECT o.en FROM osm o
         WHERE ST_DWithin(o.geom::geography, n.geom::geography, 3000)
           AND (o.he_norm = n.name_norm OR similarity(o.he_norm, n.name_norm) > 0.6)
         ORDER BY o.he_norm = n.name_norm DESC, similarity(o.he_norm, n.name_norm) DESC LIMIT 1)
       WHERE n.type = 'neighborhood' AND n.name_en IS NULL`,
    );
  }

  /** Official Hebrew city name → code. */
  async findCityCodes(): Promise<Map<string, number>> {
    const { rows } = await this.c.query(`SELECT name_he, id FROM areas WHERE type = 'locality'`);
    return new Map(rows.map((r) => [r.name_he, r.id]));
  }

  /** `x`/`y` are ITM (EPSG:2039). Batched into one round-trip per call. */
  async insertAreas(areas: NewArea[]) {
    if (!areas.length) return;
    await this.c.query(
      `INSERT INTO areas (id, city_id, name_he, name_en, name_norm, geom, year_change_pct, source_version)
       SELECT id, city_id, name_he, name_en, name_norm,
              ST_Transform(ST_SetSRID(ST_MakePoint(x, y), 2039), 4326),
              year_change_pct, source_version
       FROM unnest($1::int[], $2::int[], $3::text[], $4::text[], $5::text[], $6::float8[], $7::float8[], $8::float8[], $9::text[])
         AS t(id, city_id, name_he, name_en, name_norm, x, y, year_change_pct, source_version)`,
      [
        areas.map((a) => a.id),
        areas.map((a) => a.cityId),
        areas.map((a) => a.nameHe),
        areas.map((a) => a.nameEn),
        areas.map((a) => a.nameNorm),
        areas.map((a) => a.x),
        areas.map((a) => a.y),
        areas.map((a) => a.yearChangePct),
        areas.map((a) => a.sourceVersion),
      ],
    );
  }

  async insertPriceIndex(rows: { quarter: string; value: string }[]) {
    await this.c.query(`INSERT INTO price_index SELECT q, v FROM unnest($1::date[], $2::numeric[]) AS t(q, v)`, [
      rows.map((r) => r.quarter),
      rows.map((r) => r.value),
    ]);
  }

  /** One round-trip per batch instead of per row. */
  async insertPrices(rows: PriceRow[]) {
    await this.c.query(`INSERT INTO area_prices SELECT * FROM unnest($1::int[], $2::text[], $3::date[], $4::int[])`, [
      rows.map((r) => r.id),
      rows.map((r) => r.rooms),
      rows.map((r) => r.quarter),
      rows.map((r) => r.price),
    ]);
  }

  /** Statistical areas are dissolved by city + quarter number, then neighborhoods are placed by their point. */
  async insertQuarters(
    areas: { code: number; en: null | string; geometry: unknown; he: null | string; number: number }[],
  ) {
    const { rowCount } = await this.c.query(
      `INSERT INTO quarters (id, city_id, number, name_he, name_en, boundary)
       SELECT code * 100 + number, code, number, he, en,
              ST_Multi(ST_CollectionExtract(ST_Union(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(g), 4326))), 3))
       FROM unnest($1::int[], $2::int[], $3::text[], $4::text[], $5::text[]) AS t(code, number, he, en, g)
       GROUP BY code, number, he, en`,
      [
        areas.map((a) => a.code),
        areas.map((a) => a.number),
        areas.map((a) => a.he),
        areas.map((a) => a.en),
        areas.map((a) => JSON.stringify(a.geometry)),
      ],
    );
    // A point on a shared border touches two quarters: ORDER BY makes the pick the same on every run.
    await this.c.query(`UPDATE areas n SET quarter_id = (SELECT q.id FROM quarters q
        WHERE q.city_id = n.city_id AND ST_Intersects(q.boundary, n.geom) ORDER BY q.id LIMIT 1)
      WHERE n.type = 'neighborhood'`);
    return rowCount;
  }

  async insertSample(rows: (ReturnType<typeof parseSampleRow> & { lineNo: number; raw: Record<string, string> })[]) {
    await this.c.query(
      `INSERT INTO sample_deals (line_no, raw, city_id, rooms, price, deal_date)
       SELECT * FROM unnest($1::int[], $2::jsonb[], $3::int[], $4::numeric[], $5::bigint[], $6::date[])`,
      [
        rows.map((r) => r.lineNo),
        rows.map((r) => JSON.stringify(r.raw)),
        rows.map((r) => r.city_id),
        rows.map((r) => r.rooms),
        rows.map((r) => r.price),
        rows.map((r) => r.deal_date),
      ],
    );
  }

  /**
   * A polygon is kept only if it contains (or lies within 500 m of) nadlan's official point,
   * so a same-name place elsewhere is ignored. Batched into one round-trip.
   */
  async updateDistricts(rows: { id: number; nameEn: null | string; polygon: ReturnType<typeof toMultiPolygon> }[]) {
    if (!rows.length) return 0;
    const { rowCount } = await this.c.query(
      `UPDATE areas SET
         name_en = coalesce(t.name_en, areas.name_en),
         boundary = CASE WHEN t.g IS NULL THEN NULL ELSE (
           SELECT g FROM (SELECT ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON(t.g), 4326)) g) x
           WHERE ST_DWithin(g::geography, areas.geom::geography, 500) AND GeometryType(g) = 'MULTIPOLYGON') END
       FROM unnest($1::int[], $2::text[], $3::text[]) AS t(id, name_en, g)
       WHERE areas.id = t.id AND areas.type = 'neighborhood'`,
      [
        rows.map((r) => r.id),
        rows.map((r) => r.nameEn),
        rows.map((r) => (r.polygon ? JSON.stringify(r.polygon) : null)),
      ],
    );
    return rowCount ?? 0;
  }
}
