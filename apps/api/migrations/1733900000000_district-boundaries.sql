-- Up Migration
-- District (neighborhood) polygons from Nominatim; null where OSM has no area for it.
ALTER TABLE neighborhoods ADD COLUMN boundary geometry(MultiPolygon, 4326);
ALTER TABLE neighborhoods ADD COLUMN osm_ref text;
CREATE INDEX neighborhoods_boundary_idx ON neighborhoods USING gist (boundary);

-- Down Migration
DROP INDEX neighborhoods_boundary_idx;
ALTER TABLE neighborhoods DROP COLUMN osm_ref, DROP COLUMN boundary;
