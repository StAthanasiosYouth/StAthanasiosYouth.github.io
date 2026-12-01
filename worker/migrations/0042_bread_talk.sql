-- «خبزنا اليومي» P5b — التفاعل مع «مناسبات كنيستنا» (docs/daily-bread/saints/P5b-PLAN.md §4). Additive only: three new
-- tables and settings rows. Nothing reads them while BREAD_TALK = '0' (the public routes answer `disabled`).
-- Rollback: BREAD_TALK = '0'; the tables stay (forward-only, nothing older depends on them).

-- one row per card a year: its counts (what every visitor reads), how long it stays after its day, its locks
CREATE TABLE bread_talk_posts (
  key          TEXT PRIMARY KEY,               -- occ:<occasion id>:<Gregorian year> (P5's stable key)
  occasion_id  TEXT NOT NULL,
  day          TEXT NOT NULL,                  -- the occasion's Cairo day that year (worked out by the Worker)
  stay_days    INTEGER,                        -- days shown after its day (NULL = the default, bread_talk_stay)
  shown_until  TEXT NOT NULL,                  -- the last Cairo day it shows (day + stay)
  r_like       INTEGER NOT NULL DEFAULT 0,
  r_love       INTEGER NOT NULL DEFAULT 0,
  r_care       INTEGER NOT NULL DEFAULT 0,
  r_pray       INTEGER NOT NULL DEFAULT 0,
  r_sad        INTEGER NOT NULL DEFAULT 0,
  comments     INTEGER NOT NULL DEFAULT 0,     -- the ones still shown
  locked_ms    INTEGER,                        -- «اقفل التعليقات»
  locked_by    TEXT,
  cleared_ms   INTEGER,                        -- «امسح كل التعليقات»
  cleared_by   TEXT,
  created_ms   INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX bread_talk_posts_shown ON bread_talk_posts (shown_until);

-- ONE reaction per person (account) or device a card, like Facebook; gone when the card stops showing (counts stay)
CREATE TABLE bread_talk_reactions (
  key          TEXT NOT NULL,
  actor        TEXT NOT NULL,                  -- salted hash of 'a:' + account id or 'd:' + the device's seed; never the id
  kind         TEXT NOT NULL CHECK (kind IN ('like', 'love', 'care', 'pray', 'sad')),
  created_ms   INTEGER NOT NULL,
  PRIMARY KEY (key, actor)
) WITHOUT ROWID;

CREATE TABLE bread_talk_comments (
  id             TEXT PRIMARY KEY,             -- tc-<hex>
  key            TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  shown_name     TEXT NOT NULL,                -- first name + father's name, at the time of writing
  state          TEXT NOT NULL,                -- eligible | guest (the admin's view only)
  text           TEXT NOT NULL,                -- '' once deleted
  created_ms     INTEGER NOT NULL,
  deleted_ms     INTEGER,
  deleted_by     TEXT,                         -- 'self' | the admin's email
  deleted_why    TEXT                          -- unsuitable | spam | private | other | cleared | expired (the servants' only)
);
CREATE INDEX bread_talk_comments_key ON bread_talk_comments (key, created_ms DESC);
CREATE INDEX bread_talk_comments_time ON bread_talk_comments (created_ms DESC);
CREATE INDEX bread_talk_comments_who ON bread_talk_comments (participant_id, key);

INSERT INTO settings (key, value, updated_at, updated_by) VALUES
  ('BREAD_TALK', '0', 0, 'migration'),
  ('bread_talk_stay', '1', 0, 'migration'),
  ('bread_talk_accounts_only', '0', 0, 'migration')
ON CONFLICT(key) DO NOTHING;
