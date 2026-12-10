export interface FlyTarget {
  key: number;
  lat: number;
  lon: number;
  zoom: number;
}
export interface Selection {
  cityCode: number;
  neighborhoodId: null | number;
}
export const NEIGHBORHOOD_ZOOM = 12;
/** Each step down (city → district → neighborhood) zooms in further; a district fits within its pair. */
export const ZOOM = { city: NEIGHBORHOOD_ZOOM, district: [13, 14], neighborhood: 15 } as const;
