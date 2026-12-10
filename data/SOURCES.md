# Data sources (snapshots in `data/raw/`)

Re-fetch with `node data/fetch.mjs [cbsLocalities|fredIndex|nadlan|osm|nominatim|quarters]` (axios). Fetched 2026-12-10.

| File | Source | What | License / terms |
|---|---|---|---|
| `nadlan/settlement-{code}.json`, `nadlan/neighborhood-{id}.json` | `data.nadlan.gov.il/api/pages/{settlement,neighborhood}/buy/{id}.json` | Average deal price per quarter by room bucket (3, 4, 5+, all) for city / neighborhood / country; neighborhood list; ITM (EPSG:2039) point; 12-month change; data version `20-08-2026` | Public static JSON of the Israeli government real-estate site |
| `cbs-localities.json` | `api.cbs.gov.il/Dictionary/geo/localities/{code}?expand=true` | Official locality names (he/en), district, population | CBS public API |
| `fred-hpi.csv` | FRED series `QILN628BIS` (BIS, source: CBS) | Israel residential property price index, quarterly, 1994Q1– | Public. Values after 2026-01-01 are treated as unconfirmed and not loaded (`CONFIRMED_INDEX_UNTIL`) |
| `osm-neighborhoods.json` | OpenStreetMap via Overpass (`maps.mail.ru` mirror; `overpass-api.de` bans shared IPs) | `place=neighbourhood/suburb/quarter` with `name:en` → English neighborhood names | ODbL, attribution required |
| `nominatim-districts.json` | Nominatim `/search` (q = official district name, bounded to a ±2.5 km box around nadlan's point), 1 req/s, identifying User-Agent, run once | District (neighborhood) polygons + `name:en`. Ingest keeps a polygon only if it lies within 500 m of nadlan's official point | ODbL, attribution required; Nominatim usage policy (no per-user runtime calls) |
| `cbs-quarters.json` | CBS ArcGIS `Statistical__Areas_2022/FeatureServer/0` (owner `ISRAEL_CBS_GIS`), cities with `ROVA` | Statistical-area polygons; ingest unions them into city quarters (UI "District") | Reuse terms not stated on the layer; confirm before public use |
| `quarter-names.json` | Written by hand from the nadlan neighborhoods inside each quarter | City code → CBS quarter number → he/en name. Not official names | Ours |
| `madlan_deals_sample.csv` | Madlan challenge | 530 rows, loaded as-is (no cleaning), comparison only | Provided for evaluation |

Not used, and why:
- **odata.org.il "מאגר עסקאות הנדל"ן"** (~1M individual deals, CC-BY 4.0): behind a Cloudflare challenge, so it can't be fetched by script; years unknown. Ingest can be extended to take its CSV if downloaded manually.
- **nadlan.gov.il individual deals** (`/deals`, street pages): 403 for automated access. Not scraped.
- **CBS Table 2.2 (PDF)**: average prices by city and rooms. Redundant with nadlan's city series, which is per quarter and machine-readable.
- **CBS locality list endpoint (paged)**: the WAF resets connections when requests carry a custom User-Agent; fetched per city id instead.
