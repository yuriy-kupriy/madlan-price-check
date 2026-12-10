import { Inject, Injectable } from '@nestjs/common';

import { Pool } from 'pg';

import { PG } from '../database/database.constants';

@Injectable()
export class LlmCacheRepository {
  constructor(@Inject(PG) private readonly db: Pool) {}

  async deleteOlderThan(days: number): Promise<void> {
    await this.db.query(`DELETE FROM llm_cache WHERE created_at < now() - make_interval(days => $1)`, [days]);
  }

  async find(key: string): Promise<null | string> {
    const { rows } = await this.db.query(`SELECT value FROM llm_cache WHERE key = $1`, [key]);
    const value: unknown = rows[0]?.value;
    return typeof value === 'string' ? value : null; // jsonb: a legacy non-string row would crash the reply checks
  }

  async save(key: string, value: string): Promise<void> {
    await this.db.query(
      `INSERT INTO llm_cache (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, created_at = now()`,
      [key, JSON.stringify(value)],
    );
  }
}
