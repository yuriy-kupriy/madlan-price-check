import { Module } from '@nestjs/common';

import { DatabaseModule } from '../database/database.module';
import { IngestRepository } from './ingest.repository';
import { IngestService } from './ingest.service';

/** Not part of AppModule: bootstrapped on its own by run.ts as a one-off job. */
@Module({
  imports: [DatabaseModule],
  providers: [IngestService, IngestRepository],
})
export class IngestModule {}
