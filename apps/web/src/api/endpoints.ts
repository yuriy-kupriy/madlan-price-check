import type {
  AreaFeatureProps,
  CheckRequest,
  CheckResponse,
  MetaResponse,
  Property,
  QuarterProps,
} from '@madlan/shared';

import { http } from '@/lib/http';

export type AreaCollection = GeoJSON.FeatureCollection<
  GeoJSON.MultiPolygon | GeoJSON.Point | GeoJSON.Polygon,
  AreaFeatureProps
>;
export type DataQuality = Record<string, number | string>;
export type QuarterCollection = GeoJSON.FeatureCollection<GeoJSON.MultiPolygon | GeoJSON.Polygon, QuarterProps>;

/** Thin typed wrappers; `signal` lets TanStack Query cancel requests it no longer needs. */
export const endpoints = {
  areas: (signal?: AbortSignal) => http.get<AreaCollection>('/areas', { signal }).then((r) => r.data),
  check: (body: CheckRequest) => http.post<CheckResponse>('/check', body).then((r) => r.data),
  dataQuality: (signal?: AbortSignal) => http.get<DataQuality>('/data-quality', { signal }).then((r) => r.data),
  meta: (signal?: AbortSignal) => http.get<MetaResponse>('/meta', { signal }).then((r) => r.data),
  parse: (text: string, signal?: AbortSignal) =>
    http.post<Partial<Property>>('/check/parse', { text }, { signal }).then((r) => r.data),
  quarters: (signal?: AbortSignal) => http.get<QuarterCollection>('/quarters', { signal }).then((r) => r.data),
};
