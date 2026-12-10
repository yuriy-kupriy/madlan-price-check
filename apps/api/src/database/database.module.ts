import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';

import { Pool, types } from 'pg';

import { PG } from './database.constants';

// DATE columns as 'YYYY-MM-DD' strings: converting to a local-time Date shifts quarters across timezones.
types.setTypeParser(1082, (v) => v);

@Global()
@Module({
  exports: [PG],
  providers: [
    {
      provide: PG,
      useFactory: () => {
        const pool = new Pool({
          connectionString: process.env.DATABASE_URL,
          max: 10,
          ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
        });
        // Without a listener, a dropped idle connection (database restart) kills the process.
        pool.on('error', (e) => new Logger('PG').warn(`idle client error: ${e.message}`));
        return pool;
      },
    },
  ],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(PG) private readonly pool: Pool) {}

  onApplicationShutdown() {
    return this.pool.end();
  }
}
