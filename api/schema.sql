-- RKG wall — D1 (SQLite) schema.
-- Apply with:  yarn db:init   (wrangler d1 execute rkg-wall --remote --file=schema.sql)

CREATE TABLE IF NOT EXISTS nazwy (
  id            TEXT PRIMARY KEY,
  klucz         TEXT NOT NULL UNIQUE,          -- normalised wynik (dedupe key)
  wynik         TEXT NOT NULL,                 -- the inflected club name
  typ           TEXT NOT NULL,
  przymiotnik   TEXT NOT NULL,                 -- base adjective the client sent
  rzeczownik    TEXT NOT NULL,
  liczba        TEXT NOT NULL,
  przypadek     TEXT NOT NULL,
  rola_przywodca TEXT,                          -- leadership titles (optional)
  rola_zastepca  TEXT,
  rola_czlonek   TEXT,
  nick          TEXT,                          -- optional public nick
  zgloszenia    INTEGER NOT NULL DEFAULT 1,    -- how many people generated it
  wynik_glosow  INTEGER NOT NULL DEFAULT 0,    -- sum of votes
  ukryte        INTEGER NOT NULL DEFAULT 0,    -- manual takedown flag
  kiedy         INTEGER NOT NULL               -- epoch ms of first submission
);

CREATE INDEX IF NOT EXISTS nazwy_top  ON nazwy (ukryte, wynik_glosow DESC, kiedy DESC);
CREATE INDEX IF NOT EXISTS nazwy_nowe ON nazwy (ukryte, kiedy DESC);

CREATE TABLE IF NOT EXISTS glosy (
  nazwa_id  TEXT NOT NULL,
  glosujacy TEXT NOT NULL,                     -- per-device random id
  wartosc   INTEGER NOT NULL,                  -- +1 / -1
  kiedy     INTEGER NOT NULL,
  PRIMARY KEY (nazwa_id, glosujacy)
);

-- Lightweight per-device sliding-window quota log. Submissions use a strict
-- one-per-24-hours window; votes have their own higher hourly allowance.
CREATE TABLE IF NOT EXISTS zdarzenia (
  id        TEXT,                              -- unique reservation id (new rows)
  glosujacy TEXT NOT NULL,
  siec      TEXT,                              -- secret HMAC; never a raw IP address
  rodzaj    TEXT NOT NULL,                     -- 'zgloszenie' | 'glos'
  kiedy     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS zdarzenia_idx ON zdarzenia (glosujacy, rodzaj, kiedy);
CREATE UNIQUE INDEX IF NOT EXISTS zdarzenia_id ON zdarzenia (id) WHERE id IS NOT NULL;
CREATE INDEX IF NOT EXISTS zdarzenia_siec_idx
  ON zdarzenia (siec, rodzaj, kiedy) WHERE siec IS NOT NULL;

CREATE TABLE IF NOT EXISTS raporty (
  nazwa_id  TEXT NOT NULL,
  glosujacy TEXT NOT NULL,
  powod     TEXT NOT NULL,
  kiedy     INTEGER NOT NULL,
  PRIMARY KEY (nazwa_id, glosujacy)
);

CREATE INDEX IF NOT EXISTS raporty_nazwa ON raporty (nazwa_id, kiedy DESC);

CREATE TABLE IF NOT EXISTS historia_moderacji (
  id       TEXT PRIMARY KEY,
  nazwa_id TEXT NOT NULL,
  wynik    TEXT NOT NULL,
  akcja    TEXT NOT NULL,
  raporty  INTEGER NOT NULL DEFAULT 0,
  kiedy    INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS historia_moderacji_kiedy
  ON historia_moderacji (kiedy DESC);

CREATE TABLE IF NOT EXISTS pokoniuchy (
  world_rebirth INTEGER NOT NULL,
  room_id       INTEGER NOT NULL,
  creature_id   TEXT NOT NULL,
  short         TEXT NOT NULL,
  PRIMARY KEY (world_rebirth, room_id, creature_id)
);

CREATE TABLE IF NOT EXISTS pokoniuchy_uploads (
  world_rebirth   INTEGER NOT NULL,
  installation_id TEXT NOT NULL,
  PRIMARY KEY (world_rebirth, installation_id)
);
