CREATE TABLE IF NOT EXISTS pokoniuchy (
  world_rebirth INTEGER NOT NULL,
  room_id       INTEGER NOT NULL,
  creature_id   TEXT NOT NULL,
  short         TEXT NOT NULL,
  PRIMARY KEY (world_rebirth, room_id, creature_id)
);
