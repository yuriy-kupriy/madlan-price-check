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
  type: 'locality' | 'neighborhood';
  yearChangePct: null | number;
}

/** All SQL behind the map and place lookups. */
@Injectable()
export class AreasRepository {
  constructor(@Inject(PG) private readonly db: Pool) {}

  async dataQuality() {
    const { rows } = await this.db.query(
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
    const { rows } = await this.db.query(
      `SELECT id FROM areas WHERE type = 'neighborhood' AND city_id = $1 AND similarity(name_norm, $2) > 0.4
       ORDER BY similarity(name_norm, $2) DESC, id LIMIT 1`,
      [cityCode, name],
    );
    return rows[0]?.id ?? null;
  }

  async findQuarters() {
    const { rows } = await this.db.query(
      `SELECT id, city_id, number, name_he, name_en FROM quarters ORDER BY city_id, number`,
    );
    return rows;
  }

  async findQuarterShapes() {
    const { rows } = await this.db.query(
      `SELECT id, city_id, number, name_he, name_en, ST_AsGeoJSON(ST_SimplifyPreserveTopology(boundary, 0.0001), 5) g FROM quarters`,
    );
    return rows;
  }

  /** Every area with its headline stats; `boundary` is GeoJSON text, or null where only a point is known. */
  async findShapes() {
    const { rows } = await this.db.query(
      `WITH sample AS (SELECT city_id, count(*)::int n FROM sample_deals WHERE parsed GROUP BY city_id)
       SELECT a.type, a.id, a.city_id, a.name_he, a.name_en, ST_X(a.geom) lon, ST_Y(a.geom) lat,
              s.baseline, coalesce(s.quarters, 0) quarters, a.year_change_pct, coalesce(sm.n, 0) sample_count,
              -- ~10 m simplification + 5 decimals keeps ~600 polygons small enough for one cached response.
              ST_AsGeoJSON(ST_SimplifyPreserveTopology(a.boundary, 0.0001), 5) AS boundary
       FROM areas a
       LEFT JOIN area_stats s ON s.area_id = a.id AND s.rooms = 'all'
       LEFT JOIN sample sm ON sm.city_id = a.id`,
    );
    return rows;
  }

  async latestIndexQuarter(): Promise<string> {
    const { rows } = await this.db.query(`SELECT max(quarter) q FROM price_index`);
    return rows[0].q;
  }
}
