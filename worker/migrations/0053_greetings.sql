-- «الأعياد»: the greetings of the big church feasts, and the messages the admin writes by hand (worker/src/greet).
-- Additive, forward-only. Separate from «خبزنا اليومي» and its notes (bread_notes).

-- what the admin changed of a feast; no row (or NULL) = the words, time and switch of greet/feasts.js
CREATE TABLE greet_rules (
  feast  TEXT PRIMARY KEY,
  title  TEXT,
  body   TEXT,
  time   TEXT,                                  -- HH:MM, Cairo
  is_on  INTEGER,
  by     TEXT,
  at_ms  INTEGER
);

-- one row per greeting sent: the id makes a second send of the same one impossible
CREATE TABLE greet_notes (
  id         TEXT PRIMARY KEY,                  -- greet:<feast>:<day> | greet:own:<the send's key>
  kind       TEXT NOT NULL,                     -- feast | own
  feast      TEXT,
  day        TEXT NOT NULL,                     -- YYYY-MM-DD, Cairo
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  status     TEXT NOT NULL,                     -- sending | sent | failed
  why        TEXT,
  targets    INTEGER NOT NULL DEFAULT 0,
  send_id    TEXT,
  by         TEXT,                              -- the admin's email; NULL = by itself
  claimed_ms INTEGER NOT NULL,
  sent_ms    INTEGER
);
CREATE INDEX greet_notes_day ON greet_notes (day);

-- the automatic greetings are off until the owner opens them
INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES ('GREET_NOTIFY', '0', 0);
