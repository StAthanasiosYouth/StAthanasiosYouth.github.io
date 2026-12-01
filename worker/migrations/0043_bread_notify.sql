-- «خبزنا اليومي» P6 — the automatic notifications «نحب نفكّرك» and «مناسبات كنيستنا» (docs/daily-bread/saints/P6-PLAN.md).
-- Additive only: four new tables and settings rows. Nothing reads them while BREAD_NOTIFY = '0' (the minute cron skips the
-- step before asking D1; the public routes answer `disabled`). Rollback: BREAD_NOTIFY = '0'; the tables stay.

-- a day's notes, planned once a day from the PUBLISHED files (occasions.json, feasts/<month>); one per kind a day
CREATE TABLE bread_notes (
  id          TEXT PRIMARY KEY,                -- note:<kind>:<YYYY-MM-DD>
  day         TEXT NOT NULL,                   -- the Cairo day
  kind        TEXT NOT NULL CHECK (kind IN ('occ', 'feast')),
  ref         TEXT NOT NULL,                   -- the occasion id, or the feast's person (its name for an older file)
  minute      INTEGER NOT NULL,                -- Cairo minute of the day it goes (after the gap rule)
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  url         TEXT NOT NULL,
  image       TEXT,                            -- /media/… (the big picture; also the bell's thumb)
  more        INTEGER NOT NULL DEFAULT 0,      -- other occasions the same day (one notification a day)
  bread_day   INTEGER NOT NULL DEFAULT 0,      -- 1 = «خبزنا اليومي» goes that day too: the gap is kept per device
  status      TEXT NOT NULL,                   -- due | sending | sent | failed | skipped
  why         TEXT,                            -- skipped / failed: the reason, in words
  targets     INTEGER,                         -- devices at its minute
  waits       INTEGER,                         -- devices it waits for (their own «خبزنا اليومي» time is too close)
  send_id     TEXT,
  sent_ms     INTEGER,
  planned_ms  INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX bread_notes_day ON bread_notes (day, status, minute);

-- the admin's per-occasion rules: a time of its own, or stopped (one year, or always). Saved at once, no publish
CREATE TABLE bread_note_rules (
  occasion_id TEXT PRIMARY KEY,
  time        TEXT,                            -- 'HH:MM' (NULL = the default)
  off         TEXT,                            -- NULL | 'always' | '<YYYY>' (that year only)
  by          TEXT NOT NULL,
  at_ms       INTEGER NOT NULL
) WITHOUT ROWID;

-- a device that turned one kind off in «إعداداتي» (independent of «فكّرني», bread_optout)
CREATE TABLE bread_note_optout (
  device_id   TEXT NOT NULL,                   -- push_devices.id (public)
  kind        TEXT NOT NULL CHECK (kind IN ('occ', 'feast')),
  created_ms  INTEGER NOT NULL,
  PRIMARY KEY (device_id, kind)
) WITHOUT ROWID;

-- the gap: a device whose own «خبزنا اليومي» time is too close gets the note later, at its own minute
CREATE TABLE bread_note_waits (
  note_id     TEXT NOT NULL,
  device_id   TEXT NOT NULL,
  minute      INTEGER NOT NULL,
  sent_ms     INTEGER,
  PRIMARY KEY (note_id, device_id)
) WITHOUT ROWID;
CREATE INDEX bread_note_waits_due ON bread_note_waits (note_id, minute);

INSERT OR IGNORE INTO settings (key, value, updated_at, updated_by) VALUES
  ('BREAD_NOTIFY', '0', 0, 'migration'),
  ('bread_note_occ_on', '1', 0, 'migration'),
  ('bread_note_feast_on', '1', 0, 'migration'),
  ('bread_note_occ_time', '09:00', 0, 'migration'),
  ('bread_note_feast_time', '', 0, 'migration'),
  ('bread_note_gap', '30', 0, 'migration');
