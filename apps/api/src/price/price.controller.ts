import { CheckRequest } from '@madlan/shared';

import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';

import { z } from 'zod';

import { ZodPipe } from '../common/zod.pipe';
import { PriceService } from './price.service';

const ParseRequest = z.object({ text: z.string().max(2000) });

@Controller('check')
export class PriceController {
  constructor(private readonly svc: PriceService) {}

  @HttpCode(200)
  @Post()
  @Throttle({ default: { limit: Number(process.env.CHECK_THROTTLE_LIMIT) || 15, ttl: 60_000 } })
  check(@Body(new ZodPipe(CheckRequest)) body: z.infer<typeof CheckRequest>) {
    return this.svc.check(body);
  }

  /** Regex-only reading of the text, called while the user types; never the LLM. */
  @HttpCode(200)
  @Post('parse')
  parse(@Body(new ZodPipe(ParseRequest)) body: z.infer<typeof ParseRequest>) {
    return this.svc.parse(body.text);
  }
}
