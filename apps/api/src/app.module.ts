import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { AreasModule } from './areas/areas.module';
import { PriceModule } from './price/price.module';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [
    // 60 requests/min per IP overall; /check is limited tighter on its controller.
    // Per-IP limits; raised only for e2e runs, where every test comes from 127.0.0.1.
    ThrottlerModule.forRoot([{ limit: Number(process.env.THROTTLE_LIMIT) || 60, ttl: 60_000 }]),
    DatabaseModule,
    AreasModule,
    PriceModule,
    HealthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
