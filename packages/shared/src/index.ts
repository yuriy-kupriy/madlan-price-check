import { z } from 'zod';

import { PROPERTY_LIMITS } from './format.js';

export * from './format.js';

const LANGS = ['he', 'en'] as const;
export const Lang = z.enum(LANGS);
export type Lang = z.infer<typeof Lang>;

/** Room buckets published by nadlan.gov.il. '5' means 5+, 'all' is every deal in the area. */
export const ROOM_BUCKETS = ['3', '4', '5', 'all'] as const;
export type RoomBucket = (typeof ROOM_BUCKETS)[number];

export function roomBucket(rooms: number | null | undefined): RoomBucket {
  if (rooms == null) return 'all';
  if (rooms >= 5) return '5';
  if (rooms >= 4) return '4';
  if (rooms >= 3) return '3';
  return 'all'; // nadlan publishes no bucket under 3 rooms
}

const AreaId = z.number().int().positive().max(2_147_483_647); // the DB column is int
export const Property = z.object({
  cityCode: AreaId.nullable(),
  neighborhoodId: AreaId.nullable(),
  rooms: z.number().min(PROPERTY_LIMITS.rooms.min).max(PROPERTY_LIMITS.rooms.max).nullable(),
  sizeSqm: z.number().min(PROPERTY_LIMITS.sizeSqm.min).max(PROPERTY_LIMITS.sizeSqm.max).nullable(),
  askingPrice: z.number().min(PROPERTY_LIMITS.askingPrice.min).max(PROPERTY_LIMITS.askingPrice.max).nullable(),
});
export type Property = z.infer<typeof Property>;

export const ParseRequest = z.object({ text: z.string().max(PROPERTY_LIMITS.textMax) });

export const CheckRequest = z
  .object({
    text: z.string().trim().max(PROPERTY_LIMITS.textMax).optional(),
    property: Property.partial().optional(),
    lang: z.preprocess((v) => (typeof v === 'string' ? v.toLowerCase() : v), Lang.default('he')),
  })
  .refine((r) => r.text || r.property, { message: 'text or property is required' });
export type CheckRequest = z.input<typeof CheckRequest>;

export type Confidence = 'high' | 'medium' | 'low';
export type Level = 'neighborhood' | 'locality';
export type Verdict = 'below' | 'within' | 'above';

/** Every number the explanation may mention lives here. Computed by code, never by the model. */
export interface Facts {
  areaLevel: Level;
  areaName: string;
  cityName: string;
  bucket: RoomBucket;
  /** Index-adjusted average deal price for the bucket over the window, NIS. */
  baseline: number;
  low: number;
  high: number;
  quarters: number;
  windowFrom: string; // e.g. 2024-Q2
  windowTo: string;
  /** Present only when an asking price was given; price, diffPct and verdict always move together. */
  asking: { diffPct: number; price: number; verdict: Verdict } | null;
  confidence: Confidence;
  /** Neighborhood's 12-month price change published by nadlan.gov.il, percent. */
  yearChangePct: number | null;
  sampleMedian: number | null;
  sampleCount: number;
}

export interface QuarterPoint {
  quarter: string;
  avgPrice: number;
  adjustedPrice: number;
}

export interface CheckResponse {
  property: Property;
  parse: { source: 'regex' | 'llm' | 'form'; missing: string[]; note?: string };
  facts: Facts | null;
  series: QuarterPoint[];
  explanation: { text: string; source: 'llm' | 'template' };
  area: { type: Level; id: number; lat: number; lon: number } | null;
}

export interface AreaFeatureProps {
  type: Level;
  id: number;
  cityCode: number;
  nameHe: string;
  nameEn: string | null;
  baseline: number | null; // 'all' bucket
  quarters: number;
  yearChangePct: number | null;
  sampleCount: number;
  /** Marker position [lon, lat]. Feature geometry is the district polygon when one exists, else this point. */
  center: [number, number];
}

export interface Option {
  id: number;
  nameHe: string;
  nameEn: string | null;
}
/** City quarter (UI: "District"). CBS only numbers them; names are ours and may be missing. */
export interface Quarter {
  id: number;
  number: number;
  nameHe: string | null;
  nameEn: string | null;
}
export type QuarterProps = Quarter & { cityCode: number };
export interface MetaResponse {
  cities: (Option & { quarters: Quarter[]; neighborhoods: (Option & { quarterId: number | null })[] })[];
  indexQuarter: string;
}
