import type { QuarterPoint, RoomBucket } from '@madlan/shared';

import { Inject, Injectable } from '@nestjs/common';

import { Pool } from 'pg';

import { PG } from '../database/database.constants';
import type { StatRow } from './facts';

/** All SQL behind a price check. */
@Injectable()
export class PriceRepository {
  constructor(@Inject(PG) private readonly db: Pool) {}

  async findPriceSeries(areaId: number, rooms: RoomBucket): Promise<QuarterPoint[]> {
    const { rows } = await this.db.query<QuarterPoint>(
      `SELECT quarter, avg_price AS "avgPrice", round(adj_price)::int AS "adjustedPrice"
       FROM adjusted_prices WHERE area_id = $1 AND rooms = $2 ORDER BY quarter`,
      [areaId, rooms],
    );
    return rows;
  }

  /** City-wide median of the unverified sample. */
  async findSample(cityCode: number, bucket: RoomBucket): Promise<{ count: number; median: null | number }> {
    const { rows } = await this.db.query(
      `SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY price)::bigint AS median, count(*)::int AS n FROM sample_deals
       WHERE parsed AND city_id = $1 AND ($2 = 'all' OR bucket = $2)`,
      [cityCode, bucket],
    );
    const median = rows[0]?.median;
    return { count: rows[0]?.n ?? 0, median: median == null ? null : Number(median) };
  }

  async findStats(cityCode: number, neighborhoodId: null | number): Promise<StatRow[]> {
    const { rows } = await this.db.query<StatRow>(
      `SELECT s.*, a.type AS area_type FROM area_stats s JOIN areas a ON a.id = s.area_id WHERE a.id IN ($1, $2)`,
      [cityCode, neighborhoodId ?? 0],
    );
    return rows;
  }
}
