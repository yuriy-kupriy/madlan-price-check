import type { AreaFeatureProps, MetaResponse, QuarterProps } from '@madlan/shared';
import { quarterLabel } from '@madlan/shared';

import { Injectable } from '@nestjs/common';

import { AreaRow, AreasRepository, DataQualityRow } from './areas.repository';

interface GeoFeatureCollection<P> {
  features: { geometry: unknown; properties: P; type: 'Feature' }[];
  type: 'FeatureCollection';
}

/** Data changes only on ingest (followed by a deploy/restart), so everything here is loaded once and kept in memory. */
@Injectable()
export class AreasService {
  private readonly cache = new Map<string, Promise<unknown>>();

  constructor(private readonly repo: AreasRepository) {}

  allAreas(): Promise<AreaRow[]> {
    return this.cached('areas', () => this.repo.findAll());
  }

  dataQuality(): Promise<DataQualityRow> {
    return this.cached('quality', () => this.repo.dataQuality());
  }

  geojson(): Promise<GeoFeatureCollection<AreaFeatureProps>> {
    return this.cached('geo', async () => {
      const rows = await this.repo.findShapes();
      return {
        features: rows.map((r) => {
          // 5 decimals ≈ 1 m: plenty for a marker, keeps the payload small.
          const center: [number, number] = [+r.lon.toFixed(5), +r.lat.toFixed(5)];
          return {
            geometry: r.boundary ? JSON.parse(r.boundary) : { coordinates: center, type: 'Point' },
            properties: {
              baseline: r.baseline,
              center,
              cityCode: r.city_id,
              id: r.id,
              nameEn: r.name_en,
              nameHe: r.name_he,
              quarters: r.quarters,
              sampleCount: r.sample_count,
              type: r.type,
              yearChangePct: r.year_change_pct,
            },
            type: 'Feature',
          };
        }),
        type: 'FeatureCollection',
      };
    });
  }

  getMeta(): Promise<MetaResponse> {
    return this.cached('meta', async () => {
      const [areas, indexQuarter, quarters] = await Promise.all([
        this.allAreas(),
        this.repo.latestIndexQuarter(),
        this.repo.findQuarters(),
      ]);
      return {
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
      };
    });
  }

  /** Best neighborhood in a city for a free-text name (from the LLM or the user). */
  matchNeighborhood(cityCode: number, name: string) {
    return this.repo.findNeighborhoodId(cityCode, name);
  }

  quarters(): Promise<GeoFeatureCollection<QuarterProps>> {
    return this.cached('quarters', async () => {
      const rows = await this.repo.findQuarterShapes();
      return {
        features: rows.map((r) => ({
          geometry: JSON.parse(r.g),
          properties: {
            cityCode: r.city_id,
            id: r.id,
            nameEn: r.name_en,
            nameHe: r.name_he,
            number: r.number,
          },
          type: 'Feature',
        })),
        type: 'FeatureCollection',
      };
    });
  }

  private cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    let hit = this.cache.get(key) as Promise<T> | undefined;
    if (!hit) {
      hit = load().catch((e) => {
        this.cache.delete(key);
        throw e;
      });
      this.cache.set(key, hit);
    }
    return hit;
  }
}
