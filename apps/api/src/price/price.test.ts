import type { Facts, Property } from '@madlan/shared';
import { CheckRequest } from '@madlan/shared';

import { BadRequestException } from '@nestjs/common';

import { describe, expect, it } from 'vitest';

import { normName } from '../common/text';
import { ZodPipe } from '../common/zod.pipe';
import {
  availableSlots,
  fillTemplate,
  shapeOf,
  templateExplanation,
  validateExplanation,
  validateTemplate,
} from './explain';
import { buildFacts, chooseStat, StatRow } from './facts';
import { Place, preparse } from './preparse';
import { PriceService } from './price.service';

const place = (
  type: Place['type'],
  id: number,
  cityCode: number,
  nameHe: string,
  nameEn: null | string = null,
): Place => ({ cityCode, id, nameEn, nameHe, nameNorm: normName(nameHe), type });
const PLACES = [
  place('locality', 5000, 5000, 'תל אביב-יפו', 'Tel Aviv-Yafo'),
  place('locality', 8600, 8600, 'רמת גן', 'Ramat Gan'),
  place('locality', 6300, 6300, 'גבעתיים', "Giv'atayim"),
  place('neighborhood', 1, 5000, 'רמת אביב', 'Ramat Aviv'),
  place('neighborhood', 2, 5000, 'רמת אביב ג', 'Ramat Aviv Gimel'),
  place('neighborhood', 3, 6300, 'גבעת רמב"ם'),
];

describe('preparse (golden inputs)', () => {
  const cases: [string, Partial<ReturnType<typeof preparse>>][] = [
    [
      'דירת 4 חדרים משופצת ברמת אביב, תל אביב, 98 מ"ר, קומה 3, מבקשים 3.9 מיליון',
      { askingPrice: 3_900_000, cityCode: 5000, neighborhoodId: 1, rooms: 4, sizeSqm: 98 },
    ],
    [
      '4.5 חד׳ ברמת אביב ג תל אביב 4,250,000 ₪',
      { askingPrice: 4_250_000, cityCode: 5000, neighborhoodId: 2, rooms: 4.5 },
    ],
    ['3 rooms in Ramat Gan, 75 sqm, asking 2.6M', { askingPrice: 2_600_000, cityCode: 8600, rooms: 3, sizeSqm: 75 }],
    ['בגבעתיים, גבעת רמב״ם, 3 חדרים, 2950000', { askingPrice: 2_950_000, cityCode: 6300, neighborhoodId: 3, rooms: 3 }],
    ["דירה 98 מ' בגבעתיים", { askingPrice: null, cityCode: 6300, sizeSqm: null }],
    ['4 rooms at Ramat Aviv 98', { rooms: 4, sizeSqm: 98 }],
    ['4 חדרים ברמת אביב 98, 3.9 מיליון', { askingPrice: 3_900_000, sizeSqm: 98 }],
    ['3 rooms, floor 40, 4,250,000', { sizeSqm: null }],
    ['3 חדרים רחוב הרצל 98', { sizeSqm: null }],
    ['3 rooms in Ramat Gan, asking 300 אלף', { sizeSqm: null }],
    ['דירה ברמת גן או גבעתיים', { cityCode: null }], // two cities: ambiguous, leave for the LLM/form
    ['4 rooms in Ramat Aviv', { cityCode: 5000, neighborhoodId: 1 }], // neighborhood alone names the city
    [
      '4 ROOMS IN RAMAT AVIV, TEL AVIV, 98 SQM, ASKING 3.9M',
      { askingPrice: 3_900_000, cityCode: 5000, neighborhoodId: 1, rooms: 4, sizeSqm: 98 },
    ],
    [
      '4 rooms in ramat aviv, tel aviv, 98 Sqm, 3.9m',
      { askingPrice: 3_900_000, cityCode: 5000, neighborhoodId: 1, sizeSqm: 98 },
    ],
    ['רמתיים 3 חדרים', { cityCode: null, neighborhoodId: null }],
    // phone numbers are not prices
    ['4 חדרים ברמת גן, לפרטים 0541234567', { askingPrice: null }],
    ['4 rooms in Ramat Gan, call 054-1234567', { askingPrice: null }],
    ['054 123 4567, +972-54-1234567, asking 2,900,000', { askingPrice: 2_900_000 }],
    // meters are not millions
    ['4 rooms, 5 m from the park, asking 2,900,000', { askingPrice: 2_900_000 }],
    ["4 חדרים, 5 מ' מהים, 2900000", { askingPrice: 2_900_000 }],
    ['4 rooms, 20 m² balcony', { askingPrice: null }],
    ['4 חדרים ברמת גן 3.5 מליון', { askingPrice: 3_500_000 }],
    ['3 bedrooms in Ramat Gan', { rooms: null }],
  ];
  for (const [text, expected] of cases) it(text, () => expect(preparse(text, PLACES)).toMatchObject(expected));
});

const stat = (o: Partial<StatRow>): StatRow => ({
  area_id: 1,
  area_type: 'neighborhood',
  baseline: 4_000_000,
  high: 4_200_000,
  low: 3_800_000,
  quarters: 4,
  rooms: '4',
  window_from: new Date('2024-04-01'),
  window_to: new Date('2026-01-01'),
  ...o,
});

describe('facts', () => {
  it('falls back neighborhood → city+rooms → city when data is thin', () => {
    const stats = [
      stat({ quarters: 1 }),
      stat({ area_id: 5000, area_type: 'locality', quarters: 7 }),
      stat({ area_id: 5000, area_type: 'locality', rooms: 'all' }),
    ];
    expect(chooseStat(stats, 1, 5000, '4')).toMatchObject({ area_type: 'locality', rooms: '4' });
    expect(chooseStat(stats, 1, 5000, '3')).toMatchObject({ area_type: 'locality', rooms: 'all' });
    expect(chooseStat([], 1, 5000, '3')).toBeNull();
  });

  it('computes verdict, diff and confidence in code', () => {
    const f = buildFacts(stat({}), { area: 'רמת אביב', city: 'תל אביב-יפו' }, 4_600_000, {
      sampleCount: 0,
      sampleMedian: null,
      yearChangePct: 16.06,
    });
    expect(f).toMatchObject({
      asking: { diffPct: 15, price: 4_600_000, verdict: 'above' },
      confidence: 'high',
      windowFrom: '2024-Q2',
      windowTo: '2026-Q1',
      yearChangePct: 16.1,
    });
  });
});

describe('explanation validator', () => {
  const p: Property = { askingPrice: 4_600_000, cityCode: 5000, neighborhoodId: 1, rooms: 4, sizeSqm: 98 };
  const f: Facts = buildFacts(stat({}), { area: 'רמת אביב', city: 'תל אביב-יפו' }, 4_600_000, {
    sampleCount: 0,
    sampleMedian: null,
    yearChangePct: 16.06,
  });

  it('accepts text whose numbers all come from facts, in natural formats', () => {
    expect(
      validateExplanation(
        'המחיר המבוקש 4.6 מיליון ₪ גבוה ב-15% מהממוצע של 4,000,000 ₪ ברמת אביב (4 רבעונים, 2024-Q2 עד 2026-Q1). רמת ביטחון גבוהה.',
        f,
        p,
        'he',
      ),
    ).toBeNull();
  });
  it('rejects an invented number', () => {
    expect(
      validateExplanation(
        'המחיר המבוקש גבוה ב-22% מהממוצע של 4,000,000 ₪ ברמת אביב, לפי 4 רבעונים של נתונים.',
        f,
        p,
        'he',
      ),
    ).toMatch(/unsupported number 22/);
  });
  it('rejects wrong language', () => {
    expect(
      validateExplanation(
        'The asking price is above the average of 4,000,000 for this area, confidence high.',
        f,
        p,
        'he',
      ),
    ).toBe('language');
  });
  it('template output always passes its own validator', () => {
    for (const lang of ['he', 'en'] as const)
      expect(validateExplanation(templateExplanation(f, lang), f, p, lang)).toBeNull();
  });
});

describe('slot templates', () => {
  const p: Property = { askingPrice: 4_600_000, cityCode: 5000, neighborhoodId: 1, rooms: 4, sizeSqm: 98 };
  const f = buildFacts(stat({}), { area: 'רמת אביב', city: 'תל אביב-יפו' }, 4_600_000, {
    sampleCount: 0,
    sampleMedian: null,
    yearChangePct: 16.06,
  });
  const tpl =
    'מחיר ממוצע ל{rooms} ב{areaName}: {baseline}, טווח {low}–{high} ({quarters} רבעונים, {window}). המחיר המבוקש {askingPrice} מעל הטווח ({diffPct}). רמת ביטחון גבוהה; ללא התחשבות בגודל, קומה או מצב.';

  it('accepts a digit-free template with available slots and fills it from facts', () => {
    expect(validateTemplate(tpl, f, 'he')).toBeNull();
    const text = fillTemplate(tpl, f, 'he');
    expect(text).toContain('רמת אביב');
    expect(text).toContain('גודל, קומה או מצב הנכס'); // disclaimer comes from code, not the model
    expect(text).not.toMatch(/\{\w+\}/);
    expect(validateExplanation(text, f, p, 'he')).toBeNull();
  });
  it('rejects digits, unknown slots and slots without a value', () => {
    expect(validateTemplate(tpl.replace('{quarters}', 'שבעה (7)'), f, 'he')).toBe('contains digits');
    expect(validateTemplate(tpl + ' {schools}', f, 'he')).toBe('unknown slot schools');
    expect(validateTemplate(tpl + ' {sampleMedian}', f, 'he')).toBe('unknown slot sampleMedian');
  });
  it('offers the city-wide sample only for city-level results', () => {
    const extra = { sampleCount: 5, sampleMedian: 3_000_000, yearChangePct: null };
    const names = { area: 'a', city: 'c' };
    const nb = buildFacts(stat({}), names, null, extra);
    const city = buildFacts(stat({ area_type: 'locality' }), names, null, extra);
    expect([shapeOf(nb, 'en').sample, availableSlots(nb).includes('sampleMedian')]).toEqual([null, false]);
    expect([shapeOf(city, 'en').sample, availableSlots(city).includes('sampleMedian')]).toEqual(['lower', true]);
  });
  it('gives the same cache shape to listings that differ only in price', () => {
    const g = buildFacts(stat({}), { area: 'רמת אביב', city: 'תל אביב-יפו' }, 4_900_000, {
      sampleCount: 0,
      sampleMedian: null,
      yearChangePct: 12,
    });
    expect(shapeOf(f, 'he')).toEqual(shapeOf(g, 'he'));
  });
});

describe('form-only search', () => {
  const stat = {
    area_id: 5000,
    area_type: 'locality',
    baseline: 3_000_000,
    high: 3_200_000,
    low: 2_800_000,
    quarters: 6,
    rooms: '4',
    window_from: '2025-01-01',
    window_to: '2026-01-01',
  };
  const repo = {
    findPriceSeries: async () => [],
    findSample: async () => ({ count: 0, median: null }),
    findStats: async () => [{ ...stat }],
  };
  const areas = { allAreas: async () => PLACES.map((p) => ({ ...p, lat: 32, lon: 34 })) };
  const run = async (text?: string) => {
    let calls = 0;
    const llm = {
      complete: async () => {
        calls++;
        return null;
      },
      enabled: true,
    };
    const res = await new PriceService(repo as any, areas as any, llm as any).check({
      lang: 'en',
      property: { askingPrice: 3_000_000, cityCode: 5000, rooms: 4 },
      text,
    });
    return { calls, res };
  };
  it('never calls the LLM without text', async () => {
    const { calls, res } = await run();
    expect(calls).toBe(0);
    expect(res.explanation.source).toBe('template');
  });
  it('takes the city from the neighborhood when no city is given', async () => {
    const svc = new PriceService(repo as any, areas as any, { enabled: false } as any);
    const res = await svc.check({ lang: 'en', property: { neighborhoodId: 1 } });
    expect(res.property).toMatchObject({ cityCode: 5000, neighborhoodId: 1 });
  });
  it('still calls it when there is text', async () => expect((await run('nice flat')).calls).toBeGreaterThan(0));
});

describe('request validation', () => {
  const pipe = new ZodPipe(CheckRequest);
  it('accepts the language in any case and defaults it', () => {
    expect(pipe.transform({ lang: 'EN', text: 'x' }).lang).toBe('en');
    expect(pipe.transform({ text: 'x' }).lang).toBe('he');
  });
  it('answers 400 for bad bodies', () => {
    for (const body of [
      undefined,
      'x',
      {},
      { text: '' },
      { text: 'a'.repeat(2001) },
      { property: { rooms: '4' } },
      { property: { cityCode: 3_000_000_000 } },
    ])
      expect(() => pipe.transform(body)).toThrow(BadRequestException);
  });
});
