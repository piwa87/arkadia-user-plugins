CREATE TABLE IF NOT EXISTS pokoniuchy_uploads (
  world_rebirth   INTEGER NOT NULL,
  installation_id TEXT NOT NULL,
  PRIMARY KEY (world_rebirth, installation_id)
);

INSERT INTO pokoniuchy_uploads (world_rebirth, installation_id)
SELECT DISTINCT world_rebirth, '' FROM pokoniuchy WHERE true
ON CONFLICT DO NOTHING;
