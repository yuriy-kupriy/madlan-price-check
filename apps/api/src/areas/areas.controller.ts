import { Controller, Get, Header } from '@nestjs/common';

import { AreasService } from './areas.service';

// Short max-age + ETag revalidation (304): a deploy that changes the payload shape is picked up
// within a minute instead of clients running new code against an hour-old cached response.
const CACHE_STATIC = 'public, max-age=60, must-revalidate';

@Controller()
export class AreasController {
  constructor(private readonly areas: AreasService) {}

  @Get('areas')
  @Header('Cache-Control', CACHE_STATIC)
  @Header('Content-Type', 'application/json; charset=utf-8')
  geojson() {
    return this.areas.geojson();
  }

  @Get('meta')
  @Header('Cache-Control', CACHE_STATIC)
  meta() {
    return this.areas.getMeta();
  }

  @Get('data-quality')
  @Header('Cache-Control', 'public, max-age=3600')
  quality() {
    return this.areas.dataQuality();
  }

  @Get('quarters')
  @Header('Cache-Control', CACHE_STATIC)
  @Header('Content-Type', 'application/json; charset=utf-8')
  quarters() {
    return this.areas.quarters();
  }
}
