/**
 * The two databases are deliberately separate. catalog.db is a disposable
 * replica of the game's numbers; user.db is the collection and is never rebuilt
 * from the network. A bad bundle can therefore destroy the first and cannot
 * touch the second.
 */

export const CATALOG_SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS bundle_meta (
  id              INTEGER PRIMARY KEY CHECK (id = 1),
  version         TEXT NOT NULL,
  built_at        INTEGER NOT NULL,
  oldest_source   INTEGER NOT NULL,
  json            TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS species (
  id        TEXT PRIMARY KEY,
  dex       INTEGER NOT NULL,
  name_en   TEXT NOT NULL,
  name_ja   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS form (
  id         TEXT PRIMARY KEY,
  species_id TEXT NOT NULL,
  dex        INTEGER NOT NULL,
  form_key   TEXT,
  name_en    TEXT NOT NULL,
  name_ja    TEXT NOT NULL,
  type1      TEXT NOT NULL,
  type2      TEXT,
  atk        INTEGER NOT NULL,
  def        INTEGER NOT NULL,
  sta        INTEGER NOT NULL,
  is_shadow  INTEGER NOT NULL DEFAULT 0,
  is_mega    INTEGER NOT NULL DEFAULT 0,
  is_primal  INTEGER NOT NULL DEFAULT 0,
  fast_moves TEXT NOT NULL DEFAULT '[]',
  charged_moves TEXT NOT NULL DEFAULT '[]',
  json       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS form_dex ON form(dex);
CREATE INDEX IF NOT EXISTS form_species ON form(species_id);

CREATE TABLE IF NOT EXISTS move (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  type         TEXT NOT NULL,
  power        INTEGER NOT NULL,
  duration_ms  INTEGER NOT NULL,
  energy_delta INTEGER NOT NULL,
  is_fast      INTEGER NOT NULL,
  json         TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS type_effect (
  attacker TEXT NOT NULL,
  defender TEXT NOT NULL,
  multiplier REAL NOT NULL,
  PRIMARY KEY (attacker, defender)
);

CREATE TABLE IF NOT EXISTS weather_boost (
  weather TEXT NOT NULL,
  type    TEXT NOT NULL,
  PRIMARY KEY (weather, type)
);

CREATE TABLE IF NOT EXISTS cp_multiplier (
  level_x2 INTEGER PRIMARY KEY,
  cpm      REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS raid_boss (
  id        TEXT PRIMARY KEY,
  form_id   TEXT NOT NULL,
  tier      INTEGER NOT NULL,
  raid_kind TEXT NOT NULL,
  boss_cp   INTEGER NOT NULL,
  boss_hp   INTEGER NOT NULL,
  boss_atk  INTEGER NOT NULL,
  boss_def  INTEGER NOT NULL,
  movesets  TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  ends_at   INTEGER NOT NULL,
  json      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS raid_boss_live ON raid_boss(starts_at, ends_at);

CREATE TABLE IF NOT EXISTS event (
  id         TEXT PRIMARY KEY,
  name_en    TEXT NOT NULL,
  name_ja    TEXT NOT NULL,
  starts_at  INTEGER NOT NULL,
  ends_at    INTEGER NOT NULL,
  kind       TEXT NOT NULL,
  json       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pvp_cup (
  id        TEXT PRIMARY KEY,
  name_en   TEXT NOT NULL,
  name_ja   TEXT NOT NULL,
  league    TEXT NOT NULL,
  cp_cap    INTEGER NOT NULL,
  starts_at INTEGER NOT NULL,
  ends_at   INTEGER NOT NULL,
  json      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS catalog_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export const USER_SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS pokemon (
  id           TEXT PRIMARY KEY,
  form_id      TEXT NOT NULL,
  nickname     TEXT,
  cp           INTEGER NOT NULL,
  level_x2     INTEGER NOT NULL,
  iv_atk       INTEGER NOT NULL CHECK (iv_atk BETWEEN 0 AND 15),
  iv_def       INTEGER NOT NULL CHECK (iv_def BETWEEN 0 AND 15),
  iv_sta       INTEGER NOT NULL CHECK (iv_sta BETWEEN 0 AND 15),
  fast_move    TEXT,
  charged_move TEXT,
  caught_at    INTEGER,
  flags        INTEGER NOT NULL DEFAULT 0,
  notes        TEXT,
  scan_id      TEXT,
  thumbnail_uri TEXT,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  deleted_at   INTEGER
);
CREATE INDEX IF NOT EXISTS pokemon_form ON pokemon(form_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS pokemon_level ON pokemon(level_x2 DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS pokemon_floor ON pokemon(iv_atk + iv_def + iv_sta) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS scan (
  id                TEXT PRIMARY KEY,
  platform          TEXT NOT NULL,
  game_version      TEXT,
  screen_profile_id TEXT,
  raw               TEXT,
  confidence_cp     REAL,
  confidence_iv     REAL,
  status            TEXT NOT NULL,
  created_at        INTEGER NOT NULL,
  json              TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tag (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pokemon_tag (
  pokemon_id TEXT NOT NULL,
  tag_id     TEXT NOT NULL,
  PRIMARY KEY (pokemon_id, tag_id)
);

CREATE TABLE IF NOT EXISTS party (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  boss_form  TEXT,
  config     TEXT NOT NULL,
  slots      TEXT NOT NULL,
  frozen_at  INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER
);

CREATE TABLE IF NOT EXISTS chat_room (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  topic        TEXT NOT NULL DEFAULT '',
  kind         TEXT NOT NULL,
  icon         TEXT NOT NULL,
  accent       TEXT NOT NULL,
  created_at   INTEGER NOT NULL,
  updated_at   INTEGER NOT NULL,
  last_read_at INTEGER NOT NULL DEFAULT 0,
  pinned       INTEGER NOT NULL DEFAULT 0,
  muted        INTEGER NOT NULL DEFAULT 0,
  archived     INTEGER NOT NULL DEFAULT 0,
  invite_code  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS chat_message (
  id            TEXT PRIMARY KEY,
  room_id       TEXT NOT NULL,
  author_id     TEXT NOT NULL,
  author_name   TEXT NOT NULL,
  author_handle TEXT NOT NULL DEFAULT '',
  author_accent TEXT NOT NULL DEFAULT 'moss',
  body          TEXT NOT NULL DEFAULT '',
  created_at    INTEGER NOT NULL,
  edited_at     INTEGER,
  deleted_at    INTEGER,
  reply_to_id   TEXT,
  reactions     TEXT NOT NULL DEFAULT '[]',
  card          TEXT,
  pinned        INTEGER NOT NULL DEFAULT 0,
  kind          TEXT NOT NULL DEFAULT 'text'
);
CREATE INDEX IF NOT EXISTS chat_message_room ON chat_message(room_id, created_at);
CREATE INDEX IF NOT EXISTS chat_message_created ON chat_message(created_at DESC);

CREATE TABLE IF NOT EXISTS keep_rule (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,
  value      TEXT NOT NULL,
  enabled    INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS alert (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,
  target     TEXT,
  rules      TEXT NOT NULL,
  enabled    INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS watchlist (
  form_id    TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS entitlement (
  id         TEXT PRIMARY KEY CHECK (id = 1),
  plan       TEXT NOT NULL,
  expires_at INTEGER,
  source     TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pvp_rank_cache (
  form_id   TEXT NOT NULL,
  league    TEXT NOT NULL,
  payload   TEXT NOT NULL,
  cached_at INTEGER NOT NULL,
  PRIMARY KEY (form_id, league)
);
`;
