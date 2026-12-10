import { CheckRequest, CheckResponse, Lang, Property, roomBucket } from '@madlan/shared';

import { Injectable } from '@nestjs/common';

import { z } from 'zod';

import { AreasService } from '../areas/areas.service';
import { normName } from '../common/text';
import { LlmService } from '../llm/llm.service';
import { PriceRepository } from './price.repository';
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
  try {
    return Extracted.parse(JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? ''));
  } catch {
    return null;
  }
}

const pick = <T>(...vals: (null | T | undefined)[]) => vals.find((v) => v != null) ?? null;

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
    const form = req.property ?? {};
    const regex = req.text ? preparse(req.text, places) : null;
    let source: CheckResponse['parse']['source'] = req.text ? 'regex' : 'form';
    let note: string | undefined;
    let prop: Property = {
      askingPrice: pick(form.askingPrice, regex?.askingPrice),
      cityCode: pick(form.cityCode, regex?.cityCode),
      neighborhoodId: pick(form.neighborhoodId, regex?.neighborhoodId),
      rooms: pick(form.rooms, regex?.rooms),
      sizeSqm: pick(form.sizeSqm, regex?.sizeSqm),
    };

    const needsLlm =
      req.text &&
      (prop.cityCode == null ||
        prop.rooms == null ||
        prop.askingPrice == null ||
        (prop.neighborhoodId == null && req.text.length > 15));
    if (needsLlm) {
      const llm = await this.extract(req.text!, places);
      if (llm === 'unavailable') note = 'llm_unavailable';
      else if (llm) {
        source = 'llm';
        prop = {
          askingPrice: pick(prop.askingPrice, llm.askingPrice),
          cityCode: pick(prop.cityCode, llm.cityCode),
          neighborhoodId: pick(prop.neighborhoodId, llm.neighborhoodId),
          rooms: pick(prop.rooms, llm.rooms),
          sizeSqm: pick(prop.sizeSqm, llm.sizeSqm),
        };
      }
    }
    // Final gate: anything out of range is dropped rather than trusted.
    const safe = Property.safeParse(prop);
    if (!safe.success) for (const i of safe.error.issues) (prop as any)[i.path[0]] = null;
    // A neighborhood from another city is a parsing error, not a fact.
    const nb = places.find((p) => p.type === 'neighborhood' && p.id === prop.neighborhoodId);
    if (nb) {
      if (prop.cityCode == null) prop.cityCode = nb.cityCode;
      else if (nb.cityCode !== prop.cityCode) prop.neighborhoodId = null;
    }

    const missing = (['cityCode', 'neighborhoodId', 'rooms', 'askingPrice'] as const).filter((k) => prop[k] == null);
    const parse = { missing, note, source };
    if (prop.cityCode == null) {
      return {
        area: null,
        explanation: {
          source: 'template',
          text:
            req.lang === 'he'
              ? 'לא זוהתה עיר. בחרו עיר בטופס כדי לקבל בדיקת מחיר.'
              : 'No city recognized. Pick a city in the form to get a price check.',
        },
        facts: null,
        parse,
        property: prop,
        series: [],
      };
    }

    // 2. Facts: pure code over precomputed stats.
    const bucket = roomBucket(prop.rooms);
    const stats = await this.repo.findStats(prop.cityCode, prop.neighborhoodId);
    const stat = chooseStat(stats, prop.neighborhoodId, prop.cityCode, bucket);
    if (!stat) {
      return {
        area: null,
        explanation: {
          source: 'template',
          text: req.lang === 'he' ? 'אין מספיק נתונים לאזור הזה.' : 'Not enough data for this area.',
        },
        facts: null,
        parse,
        property: prop,
        series: [],
      };
    }
    const area = places.find((p) => p.type === stat.area_type && p.id === stat.area_id)!;
    const city = places.find((p) => p.type === 'locality' && p.id === prop.cityCode)!;
    const nameOf = (p: typeof area) => (req.lang === 'en' ? (p.nameEn ?? p.nameHe) : p.nameHe);

    const [sample, series] = await Promise.all([
      this.repo.findSample(prop.cityCode, bucket === stat.rooms ? bucket : 'all'),
      this.repo.findPriceSeries(stat.area_id, stat.rooms),
    ]);
    const facts = buildFacts(stat, { area: nameOf(area), city: nameOf(city) }, prop.askingPrice, {
      sampleCount: sample.count,
      // A median of one or two unverified rows is noise, not a comparison.
      sampleMedian: sample.count >= 3 ? sample.median : null,
      yearChangePct: area.yearChangePct,
    });

    // 3. Explanation: LLM phrasing, accepted only if every number in it traces back to facts.
    // A form-only search (no text) never calls the LLM.
    const explanation = req.text?.trim()
      ? await this.explain(facts, prop, req.lang)
      : { source: 'template' as const, text: templateExplanation(facts, req.lang) };
    return {
      area: { id: area.id, lat: area.lat, lon: area.lon, type: area.type },
      explanation,
      facts,
      parse,
      property: prop,
      series,
    };
  }

  async parse(text: string) {
    return preparse(text, await this.areas.allAreas());
  }

  private async explain(
    facts: NonNullable<CheckResponse['facts']>,
    prop: Property,
    lang: Lang,
  ): Promise<CheckResponse['explanation']> {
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

  private async extract(text: string, places: Awaited<ReturnType<AreasService['allAreas']>>) {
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
