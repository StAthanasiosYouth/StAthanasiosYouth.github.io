-- Ordis: what was said to him, kept for safety as long as the Primary Admin chose (worker/src/ordis/talk.js): a week
-- unless changed, a month at most. A signed-in person's lines carry their account; a visitor's only a hash of the
-- talk's random number. Never in the nightly backup (scripts/backup.mjs). Additive only.
CREATE TABLE IF NOT EXISTS ordis_talk (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,            -- ms
  who TEXT NOT NULL,              -- a:<participant id> | v:<hash>
  account_id TEXT,                -- the participant, or NULL for a visitor
  page TEXT NOT NULL DEFAULT '/',
  said TEXT NOT NULL,
  reply TEXT NOT NULL DEFAULT '', -- '' = he had no answer (the free share was spent)
  rude INTEGER NOT NULL DEFAULT 0 -- a common rude word was seen in it
);
CREATE INDEX IF NOT EXISTS ordis_talk_at ON ordis_talk (at);
CREATE INDEX IF NOT EXISTS ordis_talk_who ON ordis_talk (who, id);
INSERT OR IGNORE INTO settings (key, value, updated_at, updated_by) VALUES ('ORDIS_TALK_HOURS', '168', 0, 'migration');
