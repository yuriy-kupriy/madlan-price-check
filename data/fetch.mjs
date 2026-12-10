// Downloads public source snapshots into data/raw. Run: node data/fetch.mjs
// Snapshots are committed so the app never depends on gov APIs at runtime.
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';

const RAW = new URL('./raw/', import.meta.url);
// CBS locality codes for every city that appears in the Madlan sample CSV.
export const CITY_CODES = [5000, 3000, 4000, 9000, 70, 6600, 7400, 8300, 7900, 6900, 8700, 8600, 8400, 6400, 6300, 6200, 2610, 1200];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, asText = false) {
  for (let attempt = 1; ; attempt++) {
    let err;
    try {
      const res = await fetch(url); // CBS WAF resets connections for custom user-agents
      if (res.ok) return asText ? res.text() : JSON.parse((await res.text()).replace(/^﻿/, ''));
      err = new Error(`${res.status} ${url}`);
      if (res.status === 403 || res.status === 404) throw err; // not transient
    } catch (e) {
      if (e === err && (e.message.startsWith('403') || e.message.startsWith('404'))) throw e;
      err = e;
    }
    if (attempt >= 4) throw err;
    await sleep(1500 * attempt);
  }
}
const save = (name, data) => writeFile(new URL(name, RAW), typeof data === 'string' ? data : JSON.stringify(data));

async function cbsLocalities() {
  // The paged list endpoint resets connections under load; fetch only the cities we need by id.
  const items = [];
  for (const code of CITY_CODES) {
    items.push((await get(`https://api.cbs.gov.il/Dictionary/geo/localities/${code}?expand=true&format=json`)).dictionary.data.localities.items);
    await sleep(300);
  }
  await save('cbs-localities.json', items);
  console.log('cbs localities', items.length);
}

async function fredIndex() {
  // BIS residential property price index for Israel (source: CBS), quarterly, 2010=100.
  await save('fred-hpi.csv', await get('https://fred.stlouisfed.org/graph/fredgraph.csv?id=QILN628BIS', true));
  console.log('fred ok');
}

// Fetched into nadlan.tmp/ and swapped in at the end: removed neighborhoods leave no stale file, and a crash keeps the old set.
async function nadlan() {
  const tmp = new URL('nadlan.tmp/', RAW);
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  let n = 0;
  for (const code of CITY_CODES) {
    const s = await get(`https://data.nadlan.gov.il/api/pages/settlement/buy/${code}.json`);
    await save(`nadlan.tmp/settlement-${code}.json`, s);
    for (const nb of s.otherNeighborhoods ?? []) {
      try {
        await save(`nadlan.tmp/neighborhood-${nb.id}.json`, await get(`https://data.nadlan.gov.il/api/pages/neighborhood/buy/${nb.id}.json`));
        n++;
      } catch (e) {
        console.warn('skip', code, nb.id, e.message);
      }
      await sleep(150); // be polite to a public server
    }
    console.log('nadlan', code, s.settlementName, (s.otherNeighborhoods ?? []).length);
  }
  await rm(new URL('nadlan/', RAW), { recursive: true, force: true });
  await rename(tmp, new URL('nadlan/', RAW));
  console.log('nadlan neighborhoods', n);
}

async function osm() {
  // English names for neighborhoods (OSM name:en). Israel bbox, nodes + way/relation centers.
  const q = `[out:json][timeout:120];(node["place"~"neighbourhood|suburb|quarter"](29.4,34.2,33.4,35.9);way["place"~"neighbourhood|suburb|quarter"](29.4,34.2,33.4,35.9);relation["place"~"neighbourhood|suburb|quarter"](29.4,34.2,33.4,35.9););out center tags;`;
  const res = await fetch('https://maps.mail.ru/osm/tools/overpass/api/interpreter' /* overpass-api.de bans shared IPs */, { method: 'POST', body: new URLSearchParams({ data: q }) });
  if (!res.ok) throw new Error(`overpass ${res.status}`);
  const d = await res.json();
  const slim = d.elements.map((e) => ({ id: `${e.type}/${e.id}`, lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, he: e.tags['name:he'] ?? e.tags.name, en: e.tags['name:en'] ?? null }));
  await save('osm-neighborhoods.json', slim);
  console.log('osm', slim.length);
}

async function quarters() {
  // City quarters (רובע): CBS statistical areas 2022; ingest dissolves them by city + ROVA. Server pages at 2000.
  const features = [];
  for (let more = true; more; ) {
    const q = new URLSearchParams({ where: `SEMEL_YISHUV IN (${CITY_CODES}) AND ROVA IS NOT NULL`, outFields: 'SEMEL_YISHUV,ROVA', outSR: '4326', geometryPrecision: '5', resultOffset: String(features.length), f: 'geojson' });
    const page = await get(`https://services2.arcgis.com/xMRYm7cNgdR5RN6F/arcgis/rest/services/Statistical__Areas_2022/FeatureServer/0/query?${q}`);
    if (!page.features?.length) throw new Error('cbs quarters: empty page'); // ArcGIS reports errors with HTTP 200
    features.push(...page.features);
    more = page.exceededTransferLimit ?? page.properties?.exceededTransferLimit ?? false;
  }
  await save('cbs-quarters.json', { type: 'FeatureCollection', features });
  console.log('cbs quarter areas', features.length);
}

const only = process.argv[2];
for (const [name, fn] of Object.entries({ cbsLocalities, fredIndex, nadlan, osm, quarters })) {
  if (!only || only === name) await fn();
}
