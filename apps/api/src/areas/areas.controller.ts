import { Controller, Get, Header } from '@nestjs/common';

import { AreasService } from './areas.service';

@Controller()
export class AreasController {
  constructor(private readonly areas: AreasService) {}

  // Short max-age + ETag revalidation (304): a deploy that changes the payload shape is picked up
  // within a minute instead of clients running new code against an hour-old cached response.
  @Get('areas')
  @Header('Cache-Control', 'public, max-age=60, must-revalidate')
  geojson() {
    return this.areas.geojson();
  }

  @Get('meta')
  @Header('Cache-Control', 'public, max-age=60, must-revalidate')
  meta() {
    return this.areas.getMeta();
  }

  @Get('data-quality')
  @Header('Cache-Control', 'public, max-age=3600')
  quality() {
    return this.areas.dataQuality();
  }

  @Get('quarters')
  @Header('Cache-Control', 'public, max-age=60, must-revalidate')
  quarters() {
    return this.areas.quarters();
  }
}
