import type { z } from 'zod';

import { BadRequestException, PipeTransform } from '@nestjs/common';

/** Validates a request body against a zod schema; the handler receives the parsed value. */
export class ZodPipe<S extends z.ZodTypeAny> implements PipeTransform<unknown, z.infer<S>> {
  constructor(private readonly schema: S) {}

  transform(value: unknown): z.infer<S> {
    const r = this.schema.safeParse(value);
    if (!r.success) throw new BadRequestException(r.error.issues.map((i) => i.message).join('; '));
    return r.data;
  }
}
