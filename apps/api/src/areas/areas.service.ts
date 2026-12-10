import type { AreaFeatureProps, MetaResponse, QuarterProps } from '@madlan/shared';
import { quarterLabel } from '@madlan/shared';

import { Injectable } from '@nestjs/common';

import { AreaRow, AreasRepository } from './areas.repository';

/** Data changes only on ingest (followed by a deploy/restart), so everything here is loaded once and kept in memory. */
@Injectable()
export class AreasService {
  private areas?: Promise<AreaRow[]>;
  private geo?: Promise<unknown>;
  private meta?: Promise<MetaResponse>;
  private quarterGeo?: Promise<unknown>;

  constructor(private readonly repo: AreasRepository) {}

  allAreas(): Promise<AreaRow[]> {
    return (this.areas ??= this.repo.findAll().catch((e) => {
      this.areas = undefined;
      throw e;
    }));
  }

  dataQuality() {
    return this.repo.dataQuality();
  }

  geojson() {
    return (this.geo ??= this.repo
      .findShapes()
      .then((rows) => ({
        features: rows.map((r) => ({
          // 5 decimals ≈ 1 m: plenty for a marker, keeps the payload small.
          geometry: r.boundary
            ? JSON.parse(r.boundary)
            : { coordinates: [+r.lon.toFixed(5), +r.lat.toFixed(5)], type: 'Point' },
          properties: {
            baseline: r.baseline,
            center: [+r.lon.toFixed(5), +r.lat.toFixed(5)],
            cityCode: r.city_id,
            id: r.id,
            nameEn: r.name_en,
            nameHe: r.name_he,
            quarters: r.quarters,
            sampleCount: r.sample_count,
            type: r.type,
            yearChangePct: r.year_change_pct,
          } satisfies AreaFeatureProps,
          type: 'Feature',
        })),
        type: 'FeatureCollection',
      }))
      .catch((e) => {
        this.geo = undefined;
        throw e;
      }));
  }

  getMeta() {
    return (this.meta ??= Promise.all([this.allAreas(), this.repo.latestIndexQuarter(), this.repo.findQuarters()])
      .then(([areas, indexQuarter, quarters]) => ({
        cities: areas
          .filter((a) => a.type === 'locality')
          .map((c) => ({
            id: c.id,
            nameEn: c.nameEn,
            nameHe: c.nameHe,
            neighborhoods: areas
              .filter((n) => n.type === 'neighborhood' && n.cityCode === c.id)
              .map(({ id, nameEn, nameHe, quarterId }) => ({ id, nameEn, nameHe, quarterId }))
              .sort((a, b) => a.nameHe.localeCompare(b.nameHe, 'he')),
            quarters: quarters
              .filter((q) => q.city_id === c.id)
              .map((q) => ({ id: q.id, nameEn: q.name_en, nameHe: q.name_he, number: q.number })),
          })),
        indexQuarter: quarterLabel(indexQuarter),
      }))
      .catch((e) => {
        this.meta = undefined;
        throw e;
      }));
  }

  /** Best neighborhood in a city for a free-text name (from the LLM or the user). */
  matchNeighborhood(cityCode: number, name: string) {
    return this.repo.findNeighborhoodId(cityCode, name);
  }

  quarters() {
    return (this.quarterGeo ??= this.repo
      .findQuarterShapes()
      .then((rows) => ({
        features: rows.map((r) => ({
          geometry: JSON.parse(r.g),
          properties: {
            cityCode: r.city_id,
            id: r.id,
            nameEn: r.name_en,
            nameHe: r.name_he,
            number: r.number,
          } satisfies QuarterProps,
          type: 'Feature',
        })),
        type: 'FeatureCollection',
      }))
      .catch((e) => {
        this.quarterGeo = undefined;
        throw e;
      }));
  }
}
