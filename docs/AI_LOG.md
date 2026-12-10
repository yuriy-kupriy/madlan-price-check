# How I worked with AI

Built with Claude Code (Claude Opus) as a pair: I set direction and made the product and data decisions; the assistant explored, wrote most of the code and tests, and I reviewed every step. Short log, in order.

1. **Brief → product.** Read the brief and profiled the CSV together (530 rows, 520 unique IDs, 29 spellings of 18 cities, 4 date formats, prices with ₪ and commas, impossible values). Checked what madlan.co.il already has: מד מדלן (a black-box valuation), מדלן AI (search), area pages. Decision: build the piece that's missing, an *explainable* price check grounded in official data.
2. **Data decision (mine).** The assistant's first plan was to normalize the sample CSV heavily. I overruled it: comparing the CSV with CBS Table 2.2 showed its price level doesn't match the market (Givatayim 3 rooms: sample median ≈ ₪4.45M vs official ≈ ₪2.8M). So the source of truth is the public registry (nadlan.gov.il averages), and the CSV is loaded as-is and shown only as an "unverified sample" comparison.
3. **Stack (mine).** NestJS + Postgres/PostGIS, React + TanStack Query + Leaflet, i18next with he/en and RTL/LTR switching. The assistant pushed back on Redis GEO and Elasticsearch (fewer than 1k points; pg_trgm handles fuzzy names). I agreed and kept them as the answer to "what would you add at 10×".
4. **Phase-0 spike.** Verified each source before building on it. Found that nadlan neighborhood JSON includes coordinates and quarterly prices per room bucket, that individual deals are 403/Cloudflare-protected, and decided not to bypass that.

## Times the AI was wrong and I caught it

- **Index point that wasn't real yet.** The AI research summary gave the FRED index as running to 2026 Q2. That last value wasn't confirmed, so I dropped it (`CONFIRMED_INDEX_UNTIL`). Using it would have shifted every "today's prices" number.
- **Quarters off by one.** The first API output said `2024-Q1–2025-Q4` while the DB said the window started 2024-04-01. Cause: `pg` turns `DATE` into a local-time JS `Date`, and in Israel's timezone midnight 1 April is 31 March UTC. Fixed by returning DATE columns as strings (`db.ts`). Caught by comparing the API response against a direct SQL query, not by trusting the green tests (the tests used UTC dates).
- **"98 מ'" as 98 million.** The first price regex treated any number before `מ'` under 100 as millions. In listings `מ'` is also meters. Tightened it to under 30 and added a golden test.
- **"Best practice" that broke the fetch.** The assistant added a descriptive User-Agent to the fetch script. The CBS WAF silently resets those connections (`ECONNRESET`), and the first theory was "flaky network, add retries". An A/B test (same URL, with and without the header) showed the real cause.
- **Map tiles that "are free".** The assistant chose CARTO Positron tiles as keyless. The screenshot showed "API KEY REQUIRED" across the map. Switched to Esri's light-gray canvas and noted it as a shortcut.
- **A cache that wouldn't hit.** The first explanation cache was keyed on the full facts, including the asking price, so almost every request would have been a model call (~8k/day). Redesigned: the model writes a digit-free *template with slots* keyed by the result's shape, and code fills in the numbers. This cut the cost and made invented numbers impossible by construction.

## Review round (mine)
After the first working version I reviewed the code and asked for: Nest modules in their own folders generated with the Nest CLI, a real CSV library instead of a hand-rolled parser, axios everywhere, district polygons from Nominatim, client components split by domain with code-splitting, a reusable TanStack Query wrapper, and Recharts instead of a hand-drawn SVG. The assistant had optimized for the fewest lines; my call was that a reviewer would rather read conventional, idiomatic structure. While doing this, the Recharts v3 tooltip types turned out to differ from v2 (`TooltipContentProps`), and the AI's first fix guessed the v2 API. The compiler caught it.

## E2E round
I asked for Base UI with CSS Modules and Playwright tests. Two things the tests caught:
- **Flaky first run.** Against the Vite dev server the page reloaded mid-test while Vite pre-bundled the newly added Base UI modules. Fix: e2e runs against the production build (`vite preview`), which is also closer to what users get.
- **Our own rate limiter.** Repeating the suite 3× failed 15 of 48 runs: all tests come from 127.0.0.1, so the 60/min (15/min on `/check`) per-IP limits returned 429. The limits are now env-configurable; the e2e run starts a separate API on :3100 with high limits instead of reusing the dev API. Production limits are unchanged. After both fixes: 48/48 green across 3 repeats.

## How I checked the AI's work
- Every claim about an external source was verified with a real request before code depended on it.
- Unit tests for every parser, the comps fallback, the validator (rejects an invented "22%"), and the LLM failure paths (timeout, circuit breaker, cache).
- End-to-end in a browser: Hebrew input → result → switch to English → `dir`, names, numbers and explanation all switch.
