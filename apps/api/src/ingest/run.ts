// One-off job: npm run ingest. Uses the same Nest DI container as the API, without an HTTP server.
import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';

import { IngestModule } from './ingest.module';
import { IngestService } from './ingest.service';

async function main() {
  const app = await NestFactory.createApplicationContext(IngestModule, { logger: ['log', 'warn', 'error'] });
  try {
    await app.get(IngestService).run(process.env.INGEST_FORCE === '1');
  } finally {
    await app.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
