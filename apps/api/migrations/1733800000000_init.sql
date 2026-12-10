-- Up Migration
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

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

CREATE TABLE price_index (
  quarter date PRIMARY KEY,
  value   numeric NOT NULL,
  source  text NOT NULL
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

CREATE TABLE llm_cache (
  key        text PRIMARY KEY,
  kind       text NOT NULL,
  value      jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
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

-- Down Migration
DROP MATERIALIZED VIEW area_stats;
DROP TABLE llm_cache, sample_deals, price_index, area_indexes, area_prices, neighborhoods, localities;
