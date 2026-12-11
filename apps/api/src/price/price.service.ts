import { CheckRequest, CheckResponse, Facts, Lang, placeName, Property, roomBucket } from '@madlan/shared';

import { Injectable } from '@nestjs/common';

import { z } from 'zod';

import type { AreaRow } from '../areas/areas.repository';
import { AreasService } from '../areas/areas.service';
import { normName } from '../common/text';
import { LlmService } from '../llm/llm.service';
import {
  availableSlots,
  fillTemplate,
  shapeOf,
  templateExplanation,
  validateExplanation,
  validateTemplate,
} from './explain';
import { buildFacts, chooseStat } from './facts';
import { preparse } from './preparse';
import { PriceRepository } from './price.repository';
import { explainSystem, explainUser, extractSystem } from './prompts';

const Extracted = z.object({
  askingPrice: z.number().nullable(),
  city: z.string().nullable(),
  neighborhood: z.string().nullable(),
  rooms: z.number().nullable(),
  sizeSqm: z.number().nullable(),
});

/** null when the model's reply is not the JSON we asked for. */
function parseExtracted(raw: string) {
  const match = raw.match(/\{[\s\S]*\}/)?.[0];
  if (!match) return null;
  let json: unknown;
  try {
    json = JSON.parse(match);
  } catch {
    return null;
  }
  const res = Extracted.safeParse(json);
  return res.success ? res.data : null;
}

const mergeProperty = (primary: Partial<Property>, fallback?: null | Partial<Property>): Property => ({
  askingPrice: primary.askingPrice ?? fallback?.askingPrice ?? null,
  cityCode: primary.cityCode ?? fallback?.cityCode ?? null,
  neighborhoodId: primary.neighborhoodId ?? fallback?.neighborhoodId ?? null,
  rooms: primary.rooms ?? fallback?.rooms ?? null,
  sizeSqm: primary.sizeSqm ?? fallback?.sizeSqm ?? null,
});

const emptyResult = (property: Property, parse: CheckResponse['parse'], text: string): CheckResponse => ({
  area: null,
  explanation: { source: 'template', text },
  facts: null,
  parse,
  property,
  series: [],
});

const isPropertyKey = (k: PropertyKey): k is keyof Property => typeof k === 'string' && k in Property.shape;

@Injectable()
export class PriceService {
  constructor(
    private readonly repo: PriceRepository,
    private readonly areas: AreasService,
    private readonly llm: LlmService,
  ) {}

  async check(req: z.infer<typeof CheckRequest>): Promise<CheckResponse> {
    const places = await this.areas.allAreas();

    // 1. Structured fields from the form win; then deterministic parsing; then the LLM fills only the gaps.
    const text = req.text;
    const regex = text ? preparse(text, places) : null;
    let source: CheckResponse['parse']['source'] = text ? 'regex' : 'form';
    let note: string | undefined;
    let prop = mergeProperty(req.property ?? {}, regex);

    if (
      text &&
      (prop.cityCode == null ||
        prop.rooms == null ||
        prop.askingPrice == null ||
        (prop.neighborhoodId == null && text.length > 15))
    ) {
      const llm = await this.extract(text, places);
      if (llm === 'unavailable') note = 'llm_unavailable';
      else if (llm) {
        source = 'llm';
        prop = mergeProperty(prop, llm);
      }
    }
    // Final gate: anything out of range is dropped rather than trusted.
    const safe = Property.safeParse(prop);
    if (!safe.success) {
      for (const i of safe.error.issues) if (isPropertyKey(i.path[0])) prop[i.path[0]] = null;
    }
    // A neighborhood from another city is a parsing error, not a fact.
    const nb = places.find((p) => p.type === 'neighborhood' && p.id === prop.neighborhoodId);
    if (nb) {
      if (prop.cityCode == null) prop.cityCode = nb.cityCode;
      else if (nb.cityCode !== prop.cityCode) prop.neighborhoodId = null;
    }

    const missing = (['cityCode', 'neighborhoodId', 'rooms', 'askingPrice'] as const).filter((k) => prop[k] == null);
    const parse = { missing, note, source };
    if (prop.cityCode == null) {
      return emptyResult(
        prop,
        parse,
        req.lang === 'he'
          ? 'לא זוהתה עיר. בחרו עיר בטופס כדי לקבל בדיקת מחיר.'
          : 'No city recognized. Pick a city in the form to get a price check.',
      );
    }

    // 2. Facts: pure code over precomputed stats.
    const bucket = roomBucket(prop.rooms);
    const stats = await this.repo.findStats(prop.cityCode, prop.neighborhoodId);
    const stat = chooseStat(stats, prop.neighborhoodId, prop.cityCode, bucket);
    const area = stat && places.find((p) => p.type === stat.area_type && p.id === stat.area_id);
    const city = places.find((p) => p.type === 'locality' && p.id === prop.cityCode);
    if (!stat || !area || !city) {
      return emptyResult(
        prop,
        parse,
        req.lang === 'he' ? 'אין מספיק נתונים לאזור הזה.' : 'Not enough data for this area.',
      );
    }
    const [sample, series] = await Promise.all([
      this.repo.findSample(prop.cityCode, bucket === stat.rooms ? bucket : 'all'),
      this.repo.findPriceSeries(stat.area_id, stat.rooms),
    ]);
    const facts = buildFacts(
      stat,
      { area: placeName(area, req.lang), city: placeName(city, req.lang) },
      prop.askingPrice,
      {
        sampleCount: sample.count,
        // A median of one or two unverified rows is noise, not a comparison.
        sampleMedian: sample.count >= 3 ? sample.median : null,
        yearChangePct: area.yearChangePct,
      },
    );

    // 3. Explanation: LLM phrasing, accepted only if every number in it traces back to facts.
    // A form-only search (no text) never calls the LLM.
    const explanation = req.text?.trim()
      ? await this.explain(facts, prop, req.lang)
      : { source: 'template' as const, text: templateExplanation(facts, req.lang) };
    return {
      area: { id: area.id, lat: area.lat, lon: area.lon, type: area.type },
      explanation,
      // shortcut: flat askingPrice/diffPct/verdict keep web builds from before `asking` working while Pages
      // and Render deploy apart; drop once the new web build has been live a while.
      facts: Object.assign(facts, {
        askingPrice: facts.asking?.price ?? null,
        diffPct: facts.asking?.diffPct ?? null,
        verdict: facts.asking?.verdict ?? 'unknown',
      }),
      parse,
      property: prop,
      series,
    };
  }

  async parse(text: string) {
    return preparse(text, await this.areas.allAreas());
  }

  private async explain(facts: Facts, prop: Property, lang: Lang): Promise<CheckResponse['explanation']> {
    const user = explainUser(shapeOf(facts, lang), availableSlots(facts));
    const usable = (r: string) => !validateTemplate(r.trim(), facts, lang);
    const tpl = (await this.llm.complete('explain', explainSystem, user, 350, usable))?.trim();
    if (tpl && !validateTemplate(tpl, facts, lang)) {
      const text = fillTemplate(tpl, facts, lang);
      // Defense in depth: the filled text must still pass the number check.
      if (!validateExplanation(text, facts, prop, lang)) return { source: 'llm', text };
    }
    return { source: 'template', text: templateExplanation(facts, lang) };
  }

  private async extract(text: string, places: AreaRow[]) {
    if (!this.llm.enabled) return 'unavailable' as const;
    const cities = places.filter((p) => p.type === 'locality');
    const raw = await this.llm.complete(
      'extract',
      extractSystem(cities.map((c) => c.nameHe)),
      text,
      200,
      (r) => parseExtracted(r) != null,
    );
    if (raw == null) return 'unavailable' as const;
    const parsed = parseExtracted(raw);
    if (!parsed) return null; // malformed output: keep whatever regex found, the form covers the rest
    const city = cities.find((c) => c.nameHe === parsed.city);
    const neighborhoodId =
      city && parsed.neighborhood ? await this.areas.matchNeighborhood(city.id, normName(parsed.neighborhood)) : null;
    return {
      askingPrice: parsed.askingPrice,
      cityCode: city?.id ?? null,
      neighborhoodId,
      rooms: parsed.rooms,
      sizeSqm: parsed.sizeSqm,
    };
  }
}
