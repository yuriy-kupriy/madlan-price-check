import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Injectable, Logger } from '@nestjs/common';

import { parse } from 'csv-parse/sync';

import { normName } from '../common/text';
import {
  type NadlanDoc,
  parseSampleRow,
  type PriceRow,
  pricesFrom,
  toMultiPolygon,
  yearChangeFrom,
} from './ingest.parsers';
import { IngestRepository, IngestWriter, type NewArea } from './ingest.repository';

// User decision: index values after this quarter are treated as unconfirmed (FRED revises the last point).
const CONFIRMED_INDEX_UNTIL = '2026-01-01';
const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

interface CbsLocality {
  localities: { ID: { id: number | string }; name_eng?: string; name_heb: string };
}
interface NadlanArea extends NadlanDoc {
  neighborhoodId: number;
  neighborhoodName: number | string;
  settlementID: number;
  version: string;
  x: number;
  y: number;
}
interface OsmPlace {
  en: null | string;
  he?: string;
  lat?: number;
  lon?: number;
}
interface QuarterFeature {
  geometry: unknown;
  properties: { ROVA: number; SEMEL_YISHUV: number };
}

/** Rebuilds every derived table from data/raw snapshots. Idempotent: one transaction, truncate + insert. */
@Injectable()
export class IngestService {
  private readonly log = new Logger('Ingest');
  private readonly raw = process.env.RAW_DIR ?? join(__dirname, '../../../../data/raw');

  constructor(private readonly repo: IngestRepository) {}

  async run(force = false) {
    // Runs on every container start; skip unless empty or forced, so restarts stay fast.
    if (!force && (await this.repo.hasData())) {
      this.log.log('data present, skipping (set INGEST_FORCE=1 to rebuild)');
      return;
    }
    const loaded = await this.repo.rebuild(async (w) => {
      await this.localities(w);
      const neighborhoods = await this.neighborhoods(w);
      const quarters = await this.quarters(w);
      const districts = await this.districtBoundaries(w);
      await this.englishNamesFromOverpass(w);
      const indexQuarters = await this.priceIndex(w);
      const sample = await this.sample(w);
      return { districts, indexQuarters, neighborhoods, quarters, ...sample };
    });
    this.log.log(JSON.stringify({ ...loaded, ...(await this.repo.counts()) }));
  }

  /** District polygons + English names from the Nominatim snapshot. */
  private async districtBoundaries(w: IngestWriter) {
    if (!existsSync(join(this.raw, 'nominatim-districts.json'))) return 0;
    const data =
      this.readJson<Record<string, { en: null | string; geojson: null | { coordinates: unknown; type: string } }>>(
        'nominatim-districts.json',
      );
    return w.updateDistricts(
      Object.entries(data).map(([id, d]) => ({ id: Number(id), nameEn: d.en, polygon: toMultiPolygon(d.geojson) })),
    );
  }

  /** Fallback English names from OSM place nodes. */
  private englishNamesFromOverpass(w: IngestWriter) {
    const osm = this.readJson<OsmPlace[]>('osm-neighborhoods.json').filter(
      (o): o is { en: string; he: string; lat: number; lon: number } => !!(o.en && o.he && o.lat && o.lon),
    );
    return w.fillEnglishNames(osm.map((o) => ({ en: o.en, heNorm: normName(o.he), lat: o.lat, lon: o.lon })));
  }

  /** CBS dictionary for names, nadlan for the ITM (EPSG:2039) point. */
  private async localities(w: IngestWriter) {
    const areas: NewArea[] = [];
    const prices: PriceRow[] = [];
    for (const it of this.readJson<CbsLocality[]>('cbs-localities.json')) {
      const l = it.localities;
      const code = Number(l.ID.id);
      const s = this.readJson<NadlanArea>(`nadlan/settlement-${code}.json`);
      const name = l.name_heb.replace(/\s+-/g, '-').trim();
      areas.push({
        cityId: code,
        id: code,
        nameEn: l.name_eng ? titleCase(l.name_eng.replace(/\s+-\s+/g, '-')) : null,
        nameHe: name,
        nameNorm: normName(name),
        sourceVersion: s.version,
        x: s.x,
        y: s.y,
        yearChangePct: yearChangeFrom(s),
      });
      prices.push(...pricesFrom(s, 'locality', code));
    }
    await w.insertAreas(areas);
    await w.insertPrices(prices);
  }

  private async neighborhoods(w: IngestWriter) {
    const areas: NewArea[] = [];
    const prices: PriceRow[] = [];
    for (const f of readdirSync(join(this.raw, 'nadlan')).filter((f) => f.startsWith('neighborhood-'))) {
      const d = this.readJson<NadlanArea>(`nadlan/${f}`);
      const name = String(d.neighborhoodName).trim(); // a few official names are numbers ("2008")
      areas.push({
        cityId: d.settlementID,
        id: d.neighborhoodId,
        nameEn: null,
        nameHe: name,
        nameNorm: normName(name),
        sourceVersion: d.version,
        x: d.x,
        y: d.y,
        yearChangePct: yearChangeFrom(d),
      });
      prices.push(...pricesFrom(d, 'neighborhood', d.neighborhoodId));
    }
    await w.insertAreas(areas);
    await w.insertPrices(prices);
    return areas.length;
  }

  /** FRED QILN628BIS: BIS index (source CBS). Quarterly, observation_date = first day of quarter. */
  private async priceIndex(w: IngestWriter) {
    const rows: { observation_date: string; QILN628BIS: string }[] = parse(
      readFileSync(join(this.raw, 'fred-hpi.csv')),
      { columns: true, skip_empty_lines: true },
    );
    const confirmed = rows.filter(
      (r) => r.observation_date <= CONFIRMED_INDEX_UNTIL && r.QILN628BIS && r.QILN628BIS !== '.',
    );
    await w.insertPriceIndex(confirmed.map((r) => ({ quarter: r.observation_date, value: r.QILN628BIS })));
    return confirmed.length;
  }

  /** City quarters: CBS statistical areas, named from our own list. */
  private quarters(w: IngestWriter) {
    const names = this.readJson<Record<string, Record<string, { en: string; he: string }>>>('quarter-names.json');
    return w.insertQuarters(
      this.readJson<{ features: QuarterFeature[] }>('cbs-quarters.json').features.map((f) => {
        const code = f.properties.SEMEL_YISHUV;
        const number = f.properties.ROVA;
        return {
          code,
          en: names[code]?.[number]?.en ?? null,
          geometry: f.geometry,
          he: names[code]?.[number]?.he ?? null,
          number,
        };
      }),
    );
  }

  private readJson<T>(p: string): T {
    return JSON.parse(readFileSync(join(this.raw, p), 'utf8').replace(/^\uFEFF/, '')) as T;
  }

  /** Madlan sample, as-is. */
  private async sample(w: IngestWriter) {
    const rows: Record<string, string>[] = parse(readFileSync(join(this.raw, 'madlan_deals_sample.csv')), {
      bom: true,
      columns: true,
      skip_empty_lines: true,
    });
    const cityCodes = await w.findCityCodes();
    await w.insertSample(rows.map((raw, i) => ({ lineNo: i + 2, raw, ...parseSampleRow(raw, cityCodes) })));
    return { sampleRows: rows.length };
  }
}
