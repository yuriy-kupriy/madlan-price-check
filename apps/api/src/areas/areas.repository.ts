import type { Level } from '@madlan/shared';

import { Inject, Injectable } from '@nestjs/common';

import { Pool } from 'pg';

import { PG } from '../database/database.constants';

export interface AreaRow {
  cityCode: number;
  id: number;
  lat: number;
  lon: number;
  nameEn: null | string;
  nameHe: string;
  nameNorm: string;
  quarterId: null | number;
  type: Level;
  yearChangePct: null | number;
}

export interface DataQualityRow {
  nadlan_version: null | string;
  neighborhoods: number;
  neighborhoods_boundary: number;
  neighborhoods_en: number;
  price_points: number;
  sample_city_unmatched: number;
  sample_date_unparsed: number;
  sample_parsed: number;
  sample_price_unparsed: number;
  sample_rooms_unparsed: number;
  sample_rows: number;
}

export interface QuarterRow {
  city_id: number;
  id: number;
  name_en: null | string;
  name_he: null | string;
  number: number;
}

export interface QuarterShapeRow extends QuarterRow {
  g: string;
}

export interface ShapeRow {
  baseline: null | number;
  boundary: null | string;
  city_id: number;
  id: number;
  lat: number;
  lon: number;
  name_en: null | string;
  name_he: string;
  quarters: number;
  sample_count: number;
  type: Level;
  year_change_pct: null | number;
}

const simplifyGeoJson = (col: string) => `ST_AsGeoJSON(ST_SimplifyPreserveTopology(${col}, 0.0001), 5)`;

@Injectable()
export class AreasRepository {
  constructor(@Inject(PG) private readonly db: Pool) {}

  async dataQuality(): Promise<DataQualityRow> {
    const { rows } = await this.db.query<DataQualityRow>(
      `SELECT (SELECT count(*)::int FROM sample_deals) sample_rows,
              (SELECT count(*)::int FROM sample_deals WHERE parsed) sample_parsed,
              (SELECT count(*)::int FROM sample_deals WHERE city_id IS NULL) sample_city_unmatched,
              (SELECT count(*)::int FROM sample_deals WHERE price IS NULL) sample_price_unparsed,
              (SELECT count(*)::int FROM sample_deals WHERE deal_date IS NULL) sample_date_unparsed,
              (SELECT count(*)::int FROM sample_deals WHERE rooms IS NULL) sample_rooms_unparsed,
              (SELECT count(*)::int FROM areas WHERE type = 'neighborhood') neighborhoods,
              (SELECT count(*)::int FROM areas WHERE type = 'neighborhood' AND name_en IS NOT NULL) neighborhoods_en,
              (SELECT count(*)::int FROM areas WHERE boundary IS NOT NULL) neighborhoods_boundary,
              (SELECT count(*)::int FROM area_prices) price_points,
              (SELECT max(source_version) FROM areas) nadlan_version`,
    );
    return rows[0];
  }

  async findAll(): Promise<AreaRow[]> {
    const { rows } = await this.db.query<AreaRow>(
      `SELECT type, id, city_id AS "cityCode", name_he AS "nameHe", name_en AS "nameEn", name_norm AS "nameNorm",
              ST_Y(geom) lat, ST_X(geom) lon, quarter_id AS "quarterId", year_change_pct AS "yearChangePct" FROM areas`,
    );
    return rows;
  }

  /** Closest neighborhood name in a city by trigram similarity. */
  async findNeighborhoodId(cityCode: number, name: string): Promise<null | number> {
    const { rows } = await this.db.query<{ id: number }>(
      `SELECT id FROM areas WHERE type = 'neighborhood' AND city_id = $1 AND similarity(name_norm, $2) > 0.4
       ORDER BY similarity(name_norm, $2) DESC, id LIMIT 1`,
      [cityCode, name],
    );
    return rows[0]?.id ?? null;
  }

  async findQuarters(): Promise<QuarterRow[]> {
    const { rows } = await this.db.query<QuarterRow>(
      `SELECT id, city_id, number, name_he, name_en FROM quarters ORDER BY city_id, number`,
    );
    return rows;
  }

  async findQuarterShapes(): Promise<QuarterShapeRow[]> {
    const { rows } = await this.db.query<QuarterShapeRow>(
      `SELECT id, city_id, number, name_he, name_en, ${simplifyGeoJson('boundary')} g FROM quarters`,
    );
    return rows;
  }

  /** Every area with its headline stats; `boundary` is GeoJSON text, or null where only a point is known. */
  async findShapes(): Promise<ShapeRow[]> {
    const { rows } = await this.db.query<ShapeRow>(
      `WITH sample AS (SELECT city_id, count(*)::int n FROM sample_deals WHERE parsed GROUP BY city_id)
       SELECT a.type, a.id, a.city_id, a.name_he, a.name_en, ST_X(a.geom) lon, ST_Y(a.geom) lat,
              s.baseline, coalesce(s.quarters, 0) quarters, a.year_change_pct, coalesce(sm.n, 0) sample_count,
              -- ~10 m simplification + 5 decimals keeps ~600 polygons small enough for one cached response.
              ${simplifyGeoJson('a.boundary')} AS boundary
       FROM areas a
       LEFT JOIN area_stats s ON s.area_id = a.id AND s.rooms = 'all'
       LEFT JOIN sample sm ON sm.city_id = a.id`,
    );
    return rows;
  }

  async latestIndexQuarter(): Promise<string> {
    const { rows } = await this.db.query<{ q: string }>(`SELECT max(quarter) q FROM price_index`);
    return rows[0].q;
  }
}
