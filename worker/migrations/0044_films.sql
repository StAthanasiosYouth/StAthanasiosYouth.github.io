-- P7 — «حكاية أب» and the films to come (docs/daily-bread/saints/P7-PLAN.md §3). Additive only: two new tables and two
-- settings rows. The film files live in R2 (binding FILMS); the Worker serves them only for a published film and only
-- while FILMS = '1'. «حول كنيستنا» (/our-church/) shows only while OUR_CHURCH = '1'. Rollback: the switches to '0'.

CREATE TABLE films (
  slug        TEXT PRIMARY KEY,                -- hekayet-ab
  title       TEXT NOT NULL,
  ver         TEXT NOT NULL DEFAULT 'v1',      -- the files' folder: films/<slug>/<ver>/…
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  duration    INTEGER,                         -- seconds
  files       INTEGER NOT NULL DEFAULT 0,      -- uploaded through the Worker
  bytes       INTEGER NOT NULL DEFAULT 0,
  updated_at  INTEGER NOT NULL,
  updated_by  TEXT
) WITHOUT ROWID;

-- one row a film a Cairo day: a view = a press on play (the player sends one request, never one per segment)
CREATE TABLE film_views (
  slug  TEXT NOT NULL,
  day   TEXT NOT NULL,
  n     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (slug, day)
) WITHOUT ROWID;

INSERT INTO films (slug, title, ver, status, duration, updated_at, updated_by)
  VALUES ('hekayet-ab', 'حكاية أب', 'v1', 'draft', 3536, 0, 'migration');
INSERT OR IGNORE INTO settings (key, value, updated_at, updated_by) VALUES ('FILMS', '0', 0, 'migration');
INSERT OR IGNORE INTO settings (key, value, updated_at, updated_by) VALUES ('OUR_CHURCH', '0', 0, 'migration');
