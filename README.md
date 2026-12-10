# בדיקת מחיר — Explainable home price check (Madlan tech challenge)

**Live:** https://yuriy-kupriy.github.io/madlan-price-check/ · **Repo:** https://github.com/yuriy-kupriy/madlan-price-check

Paste a listing in Hebrew or English (or fill the form). The app shows whether the asking price is below, within or above what homes with the same room count actually sold for in that neighborhood: a range, a confidence level, the quarterly trend, and a short explanation. Every number in that explanation was computed by code from official data, not by the model. A map shows cities and neighborhoods colored by average price. The whole UI switches between Hebrew (RTL) and English (LTR).

## Why this
madlan.co.il already has מד מדלן (a valuation you have to take on trust) and מדלן AI (search). What's missing is a check you can **audit**: which data, which area, how many quarters, how sure, and what the data does *not* cover.

## Decisions on the data (the brief's "gaps")
- **Source of truth: nadlan.gov.il**, the Israeli government's average deal prices per neighborhood/city × room bucket (3, 4, 5+, all), quarterly since 2021, plus CBS locality names and the CBS home price index (via FRED) to bring older quarters to today's prices.
- **The Madlan sample CSV is loaded as-is and not cleaned.** Compared with official averages its price level doesn't look like the market (e.g. Givatayim 3 rooms: sample median ≈ ₪4.45M vs official ≈ ₪2.8M; Be'er Sheva sample ≈ 2.3× official). Of 530 rows, 261 parse without any cleaning. It appears only as a labeled "unverified sample" comparison and never feeds the calculation. The "About the data" dialog shows the counts.
- **No individual deals.** The open ~1M-deal dataset sits behind Cloudflare and nadlan's deal pages return 403 to scripts, and I don't bypass either. So comparisons are against area averages, not against hand-picked comparable deals. The UI says so.
- **Granularity: district (neighborhood), not street.** The averages are per district, so the map is too. District polygons come from a one-off Nominatim snapshot (1 req/s, cached; never called per user request, per its usage policy) and are accepted only when they sit on nadlan's official point. Districts without an OSM polygon are drawn as a point.
- **City quarters ("District" in the form and map)** sit between city and neighborhood. They are CBS statistical areas 2022 unioned by quarter number; CBS has no names, so `data/raw/quarter-names.json` maps numbers to descriptive ones. They filter and outline only, with no prices of their own.
- Details and fetch commands: [`data/SOURCES.md`](data/SOURCES.md).

## Architecture
```mermaid
flowchart LR
  subgraph Build["Build / first start"]
    RAW[data/raw snapshots<br/>nadlan · CBS · FRED · Nominatim · OSM · CSV] --> ING[IngestModule<br/>ITM→WGS84 · district polygons · index] --> PG[(Postgres + PostGIS<br/>area_prices · area_stats MV · boundaries)]
  end
  subgraph Request["POST /api/check"]
    T[text / form] --> RX[regex pre-parse<br/>he + en, prefixes]
    RX -- gaps only --> LX[LLM extract<br/>JSON, city enum]
    LX --> V[zod + trigram grounding]
    RX --> V --> F[facts: pure code<br/>area fallback, range, verdict, confidence]
    F --> LE[LLM writes digit-free template<br/>keyed by result *shape*]
    LE --> FILL[code fills slots + number validator]
    F -. model down/invalid .-> TPL[deterministic template]
  end
  PG --> F
  WEB[React + TanStack Query + Leaflet + TanStack Charts<br/>i18next he/en, RTL/LTR, lazy chunks] -->|GET /api/areas, /meta (cached)| PG
  WEB --> T
```

**What the model does vs. what code does.** Code does everything that has a right answer: parsing what regexes can parse, choosing the area (neighborhood → city, with a minimum of 2 quarters), index adjustment, range, verdict, percent difference, confidence. The model does what code does badly: (1) understanding free-form listings ("דירת ארבעה חדרים משופצת בלב פלורנטין…"), only for the fields the regex missed, with the city constrained to an enum and the neighborhood grounded by `pg_trgm` against the official list; (2) wording the explanation for each result shape, in Hebrew or English.

**How it can't invent facts.**
1. The model never receives numbers for the explanation, only the result's *shape* (level, verdict, confidence, trend sign). It returns a template with `{slots}`. A template that contains any digit, an unknown slot, or a slot without a value is rejected.
2. Code fills the slots from `Facts`, and the filled text goes through a second check: every number must match a computed value.
3. On any failure the deterministic template is used. The UI labels each explanation **"מחושב"** (template) or **"ניסוח AI · מספרים מאומתים"** (AI wording, verified numbers).
4. Thin data never yields a number: fewer than 2 published quarters means falling back to the city or "not enough data". Confidence is shown, and so is what's *not* accounted for (size, floor, condition).

A search made only with the form fields (no text) never calls the model: it gets the deterministic template. The text box and fields sync while you type: typed text fills the fields through the regex parser only (`/api/check/parse`), and field changes write a short sentence, which is not sent as text and never replaces text you typed.

**When the model fails.** 8 s timeout, a circuit breaker (3 consecutive failures → 60 s without the LLM), and `null` returns instead of exceptions. Extraction failures fall back to what the regex found, plus the form, prefilled so the user can correct it. Explanation failures fall back to the template. With `LLM_PROVIDER=null` the app runs completely; this is tested (`llm.test.ts`).

## Code layout
```
apps/api/src            NestJS, one folder per module (generated with the Nest CLI)
  database/             global pg Pool provider (PG token), DATE-as-string parser
  areas/                GET /areas (GeoJSON: district polygons or points), /meta, /data-quality
  price/                POST /check: preparse → facts → explain (+ golden tests)
  llm/                  LlmService (TanStack AI + OpenRouter): cache, timeout, circuit breaker
  ingest/               IngestModule + IngestService (csv-parse), run.ts = one-off Nest context
  health/
apps/web/src
  api/                  axios endpoints + query keys
  hooks/                useApiQuery / useApiMutation wrappers → useAreas, useMeta, useDataQuality, usePriceCheck
  components/ui         Base UI primitives (Select, Combobox, NumberField, Field, Dialog, Button) styled once
  components/map|check|charts|about|layout   feature components, each with its own *.module.css
  styles.css            design tokens + reset only; everything else is CSS Modules
  i18n/                 i18next he/en, sets <html dir>
packages/shared         zod schemas + types shared by API and web
data/fetch.mjs          snapshot script (axios), data/raw = committed snapshots
```
UI primitives come from Base UI (unstyled, accessible: keyboard, focus trap, ARIA, RTL via `DirectionProvider`) and are styled with CSS Modules. The district picker is a filterable Combobox because a city can have ~110 districts; numbers use a locale-aware NumberField.

Client bundle is code-split: the form renders first, and Leaflet (map), TanStack Charts (trend) and the About dialog load as separate chunks.

## End-to-end tests
`apps/web/e2e/app.spec.ts` (Playwright) runs against the real API + Postgres and the production build (`vite preview`), on a desktop and a mobile (Pixel 7) profile: Hebrew RTL default, he↔en switch persisted, free-text check, form with Select + filtered Combobox, About dialog (Escape closes), map draws and click prefills, and two failure paths (check API 500 → error and usable button; areas API 500 → map error, check still works). The run starts its own API on :3100 with `LLM_PROVIDER=null` (deterministic, free) and raised rate limits. `e2e/flows.spec.ts` covers the other flows: each verdict, partial or unrecognized text, language switch with a result on screen, trend chart and table, sample comparison, field resets, map hover and clicks, and failed map, chart and API loads.

## Cost at 10,000 requests/day
Measured prompt sizes: extract ≈ 300 tokens system + ≈ 100 user in, ≈ 60 out; explain ≈ 280 in, ≈ 200 out.
- **Map/meta**: $0 LLM. Served from memory with `Cache-Control` (CDN-cacheable).
- **Extraction**: only when the regex misses a field. Assuming 50% of 10k requests → 5k calls × ~400 in / 60 out ≈ **2M in + 0.3M out tokens/day**. Repeat texts hit `llm_cache`.
- **Explanation**: keyed by shape: 2 levels × 4 verdicts × 3 confidences × 4 trends × 4 sample states × 2 languages, so **at most a few thousand calls ever**, and ≈ 0/day after warm-up.
- With a small model at roughly $1 per 1M input and $5 per 1M output tokens (check the vendor's current price list), that's about **$3–4/day (~$100/month)**, almost all of it extraction.
- **At 10×**: move the LLM cache and rate limits to Redis (several API instances), put `/api/areas` behind a CDN, consider a fine-tuned small or self-hosted extraction model (the only per-request cost), and pre-warm the explanation templates for every shape at deploy time.

## What I'd rebuild first as a real Madlan feature
Comparisons against **individual deals** (Madlan has them) instead of area averages: real comparables by size, floor, condition and distance (PostGIS KNN), with the same facts → slots → validator pipeline. And keyed map tiles with Hebrew/English labels.

## What I cut, and why
- Cleaning the sample CSV: decided against (see above). Showing why is more useful than polishing it.
- Street-level geocoding: the data is per neighborhood, so street points would suggest precision that isn't there.
- Redis, Elasticsearch, vector tiles: not needed below a thousand features. Each one is the answer to "at 10×".
- Dark mode, auth, user history.

## Run locally
```bash
cp .env.example .env            # LLM_PROVIDER=null works without a key
npm install
npm run db:up                   # Postgres 16 + PostGIS on :5433
npm run build -w packages/shared && npm run build -w apps/api
npm run migrate && npm run ingest
node --env-file=.env apps/api/dist/main.js   # API on :3000
npm run dev -w apps/web         # web on :5173 (proxies /api)
npm test                        # 34 tests: parsers, golden inputs, facts, validator, LLM failures
npm run build -w apps/api && npm run test:e2e -w apps/web   # Playwright, desktop + mobile (needs the seeded DB)
```
LLM: `LLM_PROVIDER=openrouter`, `LLM_API_KEY` (an OpenRouter key), and optional `LLM_MODEL`: up to 3 comma-separated model ids, primary first, the rest fallbacks (default: free models).

## Deploy
- **Web:** GitHub Pages, built by `.github/workflows/pages.yml` on every push to `main`.
- **API + Postgres:** `render.yaml` is a Render Blueprint (Docker; runs migrations and a first-run ingest on start). Set the LLM variables there if wanted.
- **Connect them:** set the repository variable `VITE_API_URL` to the Render API URL (no trailing slash), then re-run the Pages workflow.

How it was built: [`docs/AI_LOG.md`](docs/AI_LOG.md).
