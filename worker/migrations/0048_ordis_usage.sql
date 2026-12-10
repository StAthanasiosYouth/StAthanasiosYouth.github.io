-- Ordis 04B (docs/ordis/04B-PLAN.md): how many chat messages each AI brain answered per day, its failures and when
-- its free share was last spent. Numbers only: never a message's text, a name or an address. Additive only.
CREATE TABLE IF NOT EXISTS ordis_usage (
  day TEXT NOT NULL,              -- Cairo date, YYYY-MM-DD
  brain TEXT NOT NULL,            -- gemini | groq | cerebras
  msgs INTEGER NOT NULL DEFAULT 0,
  tokens INTEGER NOT NULL DEFAULT 0,
  fails INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,                -- a short code: rate | key | model | down | bad
  last_error_at INTEGER,
  spent_at INTEGER,               -- the provider said «no more for now» (HTTP 429)
  PRIMARY KEY (day, brain)
);

-- the switch is off until the owner opens it; the order of the brains
INSERT OR IGNORE INTO settings (key, value, updated_at, updated_by) VALUES ('ORDIS_AI', '0', 0, 'migration');
INSERT OR IGNORE INTO settings (key, value, updated_at, updated_by) VALUES ('ORDIS_AI_ORDER', 'gemini,groq,cerebras', 0, 'migration');
