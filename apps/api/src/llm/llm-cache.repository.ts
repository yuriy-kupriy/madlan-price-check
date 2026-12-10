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
    return rows[0]?.value ?? null;
  }

  async save(key: string, value: string): Promise<void> {
    await this.db.query(
      `INSERT INTO llm_cache (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, created_at = now()`,
      [key, JSON.stringify(value)],
    );
  }
}
