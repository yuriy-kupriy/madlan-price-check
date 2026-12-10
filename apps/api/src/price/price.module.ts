import { Module } from '@nestjs/common';

import { AreasModule } from '../areas/areas.module';
import { LlmModule } from '../llm/llm.module';
import { PriceController } from './price.controller';
import { PriceRepository } from './price.repository';
import { PriceService } from './price.service';

@Module({
  controllers: [PriceController],
  imports: [AreasModule, LlmModule],
  providers: [PriceService, PriceRepository],
})
export class PriceModule {}
