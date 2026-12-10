-- Up Migration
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

-- Down Migration
ALTER TABLE neighborhoods DROP COLUMN quarter_id;
DROP TABLE quarters;
