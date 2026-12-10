-- Up Migration
-- Cities and neighborhoods in one table. Everything dropped here is rebuilt from data/raw by ingest,
-- which runs again because `quarters` comes out empty.
DROP MATERIALIZED VIEW area_stats;
DROP TABLE sample_deals, area_prices, area_indexes, neighborhoods, quarters, localities;

CREATE TABLE areas (
  id              int PRIMARY KEY, -- CBS locality code, or nadlan.gov.il neighborhood id
  city_id         int NOT NULL, -- a city points to itself
  type            text NOT NULL GENERATED ALWAYS AS (CASE WHEN id = city_id THEN 'locality' ELSE 'neighborhood' END) STORED,
  city_type       text NOT NULL GENERATED ALWAYS AS ('locality') STORED, -- lets the FK demand a city
  name_he         text NOT NULL,
  name_en         text,
  name_norm       text NOT NULL,
  geom            geometry(Point, 4326) NOT NULL,
  boundary        geometry(MultiPolygon, 4326), -- from Nominatim; null where OSM has no area
  quarter_id      int,
  year_change_pct float8,
  source_version  text,
  UNIQUE (id, type),
  FOREIGN KEY (city_id, city_type) REFERENCES areas (id, type)
);
CREATE INDEX areas_city_idx ON areas (city_id);

-- City quarters (רובע): CBS numbers them per city; names come from data/raw/quarter-names.json.
CREATE TABLE quarters (
  id       int PRIMARY KEY, -- city_id * 100 + number
  city_id  int NOT NULL,
  city_type text NOT NULL GENERATED ALWAYS AS ('locality') STORED,
  number   int NOT NULL,
  name_he  text,
  name_en  text,
  boundary geometry(MultiPolygon, 4326) NOT NULL,
  UNIQUE (city_id, number),
  UNIQUE (id, city_id),
  FOREIGN KEY (city_id, city_type) REFERENCES areas (id, type)
);
-- Both columns, so an area cannot sit in another city's quarter.
ALTER TABLE areas ADD FOREIGN KEY (quarter_id, city_id) REFERENCES quarters (id, city_id);

-- Average deal price per area, room bucket and quarter, as published by nadlan.gov.il.
CREATE TABLE area_prices (
  area_id   int  NOT NULL REFERENCES areas(id),
  rooms     text NOT NULL CHECK (rooms IN ('3', '4', '5', 'all')),
  quarter   date NOT NULL, -- first day of the quarter
  avg_price int  NOT NULL CHECK (avg_price > 0),
  PRIMARY KEY (area_id, rooms, quarter)
);

-- Madlan sample CSV, imported as-is. Typed columns only where the raw value parses unambiguously.
CREATE TABLE sample_deals (
  line_no   int PRIMARY KEY,
  raw       jsonb NOT NULL,
  city_id   int,
  city_type text NOT NULL GENERATED ALWAYS AS ('locality') STORED,
  rooms     numeric,
  price     bigint,
  deal_date date,
  bucket    text GENERATED ALWAYS AS (CASE WHEN rooms >= 5 THEN '5' WHEN rooms >= 4 THEN '4' WHEN rooms >= 3 THEN '3' END) STORED,
  parsed    boolean NOT NULL GENERATED ALWAYS AS (city_id IS NOT NULL AND rooms IS NOT NULL AND price IS NOT NULL AND deal_date IS NOT NULL) STORED,
  FOREIGN KEY (city_id, city_type) REFERENCES areas (id, type)
);

-- Columns nothing reads. llm_cache.created_at now drives expiry.
ALTER TABLE price_index DROP COLUMN source;
ALTER TABLE llm_cache DROP COLUMN kind;

-- Prices restated at the latest index quarter.
CREATE VIEW adjusted_prices AS
SELECT p.area_id, p.rooms, p.quarter, p.avg_price,
       p.avg_price * (SELECT value FROM price_index ORDER BY quarter DESC LIMIT 1) / i.value AS adj_price
FROM area_prices p
JOIN price_index i ON i.quarter = p.quarter;

-- Baseline per area x bucket: index-adjusted mean of the last 8 published quarters.
CREATE MATERIALIZED VIEW area_stats AS
SELECT area_id, rooms,
       round(avg(adj_price))::int AS baseline,
       round(min(adj_price))::int AS low,
       round(max(adj_price))::int AS high,
       count(*)::int              AS quarters,
       min(quarter)               AS window_from,
       max(quarter)               AS window_to
FROM adjusted_prices
WHERE quarter > (SELECT max(quarter) FROM price_index) - interval '2 years'
GROUP BY area_id, rooms;
CREATE UNIQUE INDEX area_stats_pk ON area_stats (area_id, rooms);

-- Down Migration
-- Restores the previous schema, empty: run the previous release's ingest to reload it.
DROP MATERIALIZED VIEW area_stats;
DROP VIEW adjusted_prices;
DROP TABLE sample_deals, area_prices;
ALTER TABLE areas DROP CONSTRAINT areas_quarter_id_city_id_fkey;
DROP TABLE quarters, areas;
ALTER TABLE price_index ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'FRED QILN628BIS';
ALTER TABLE llm_cache ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT '';

CREATE TABLE localities (
  code        int PRIMARY KEY,               -- CBS locality code
  name_he     text NOT NULL,
  name_en     text,
  district_he text,
  district_en text,
  population  int,
  geom        geometry(Point, 4326)
);

CREATE TABLE neighborhoods (
  id            bigint PRIMARY KEY,          -- nadlan.gov.il neighborhood id
  locality_code int NOT NULL REFERENCES localities(code),
  name_he       text NOT NULL,
  name_en       text,                        -- from OSM name:en when a match exists
  name_norm     text NOT NULL,
  geom          geometry(Point, 4326)
);
CREATE INDEX neighborhoods_geom_idx ON neighborhoods USING gist (geom);
CREATE INDEX neighborhoods_name_trgm_idx ON neighborhoods USING gin (name_norm gin_trgm_ops);
CREATE INDEX neighborhoods_locality_idx ON neighborhoods (locality_code);

-- Average deal price per area, room bucket and quarter, as published by nadlan.gov.il.
CREATE TABLE area_prices (
  area_type text NOT NULL CHECK (area_type IN ('locality', 'neighborhood')),
  area_id   bigint NOT NULL,
  rooms     text NOT NULL CHECK (rooms IN ('3', '4', '5', 'all')),
  quarter   date NOT NULL,                   -- first day of the quarter
  avg_price int  NOT NULL CHECK (avg_price > 0),
  PRIMARY KEY (area_type, area_id, rooms, quarter)
);

CREATE TABLE area_indexes (
  area_type        text NOT NULL,
  area_id          bigint NOT NULL,
  year_change_pct  numeric,
  yield_pct        numeric,
  source_version   text,
  PRIMARY KEY (area_type, area_id)
);

-- Madlan sample CSV, imported as-is. Typed columns only where the raw value parses unambiguously.
CREATE TABLE sample_deals (
  line_no       int PRIMARY KEY,
  raw           jsonb NOT NULL,
  locality_code int REFERENCES localities(code),
  rooms         numeric,
  price         bigint,
  deal_date     date,
  parsed        boolean NOT NULL
);

-- Baseline per area x bucket: index-adjusted mean of the last 8 published quarters.
CREATE MATERIALIZED VIEW area_stats AS
WITH latest AS (SELECT max(quarter) AS q FROM price_index),
adj AS (
  SELECT p.area_type, p.area_id, p.rooms, p.quarter,
         p.avg_price * (SELECT value FROM price_index WHERE quarter = (SELECT q FROM latest)) / i.value AS adj_price
  FROM area_prices p
  JOIN price_index i ON i.quarter = p.quarter
  WHERE p.quarter > (SELECT q FROM latest) - interval '2 years'
)
SELECT area_type, area_id, rooms,
       round(avg(adj_price))::int AS baseline,
       round(min(adj_price))::int AS low,
       round(max(adj_price))::int AS high,
       count(*)::int              AS quarters,
       min(quarter)               AS window_from,
       max(quarter)               AS window_to
FROM adj
GROUP BY area_type, area_id, rooms;
CREATE UNIQUE INDEX area_stats_pk ON area_stats (area_type, area_id, rooms);

-- District (neighborhood) polygons from Nominatim; null where OSM has no area for it.
ALTER TABLE neighborhoods ADD COLUMN boundary geometry(MultiPolygon, 4326);
ALTER TABLE neighborhoods ADD COLUMN osm_ref text;
CREATE INDEX neighborhoods_boundary_idx ON neighborhoods USING gist (boundary);

-- City quarters (רובע): CBS numbers them per city; names come from data/raw/quarter-names.json.
CREATE TABLE quarters (
  id int PRIMARY KEY, -- locality_code * 100 + number
  locality_code int NOT NULL REFERENCES localities(code),
  number int NOT NULL,
  name_he text,
  name_en text,
  boundary geometry(MultiPolygon, 4326) NOT NULL,
  UNIQUE (locality_code, number)
);
ALTER TABLE neighborhoods ADD COLUMN quarter_id int REFERENCES quarters(id);
