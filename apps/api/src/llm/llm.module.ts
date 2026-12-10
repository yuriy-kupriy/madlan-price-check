import { Module } from '@nestjs/common';

import { LlmCacheRepository } from './llm-cache.repository';
import { LlmService } from './llm.service';

@Module({
  exports: [LlmService],
  providers: [LlmService, LlmCacheRepository],
})
export class LlmModule {}
