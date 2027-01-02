-- Phase 10, step 1 (docs/PHASE10-PLAN.md): the games' library, their published versions, the hosts and the sessions.
-- Additive. Nothing reads it while settings.GAMES_MODULE is not '1' (and that row is not written here: absent = off).
CREATE TABLE games (
  id TEXT PRIMARY KEY,                    -- gam-…
  kind TEXT NOT NULL,                     -- worker/src/games/kinds
  title TEXT NOT NULL,
  draft TEXT NOT NULL,                    -- JSON: what the admin is writing
  rev INTEGER NOT NULL DEFAULT 1,         -- one more with every save (a save on an old one is refused)
  snapshot_id TEXT,                       -- the version hosts play; NULL = not published
  archived INTEGER NOT NULL DEFAULT 0,
  created_ms INTEGER NOT NULL,
  updated_ms INTEGER NOT NULL,
  updated_by TEXT
);
-- a published version never changes: its id is the SHA-256 of what it holds, and a session keeps the one it started with
CREATE TABLE game_snapshots (
  id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_ms INTEGER NOT NULL,
  created_by TEXT
);
CREATE INDEX game_snapshots_game ON game_snapshots (game_id, created_ms);
-- those who run a game in the meeting: not admins, no Google account, no way into the panel
CREATE TABLE game_hosts (
  id TEXT PRIMARY KEY,                    -- hst-…
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  pw_hash TEXT NOT NULL,                  -- HMAC of a generated password; it is shown once and never kept
  scope TEXT,                             -- JSON list of game ids; NULL = every published game
  active INTEGER NOT NULL DEFAULT 1,
  expires_ms INTEGER,                     -- NULL = until stopped
  fails INTEGER NOT NULL DEFAULT 0,
  locked_ms INTEGER NOT NULL DEFAULT 0,
  last_ms INTEGER,
  created_ms INTEGER NOT NULL,
  created_by TEXT,
  participant_id TEXT UNIQUE              -- a servant's own account on the site (participants.is_servant): no username or password here, and the name is read from there
);
CREATE TABLE game_host_sessions (
  token_hash TEXT PRIMARY KEY,
  host_id TEXT NOT NULL,
  created_ms INTEGER NOT NULL,
  expires_ms INTEGER NOT NULL
);
CREATE INDEX game_host_sessions_host ON game_host_sessions (host_id);
CREATE TABLE game_sessions (
  id TEXT PRIMARY KEY,                    -- ses-… (the Durable Object's name)
  code TEXT NOT NULL,                     -- six digits; free again once the session ends
  game_id TEXT NOT NULL,
  snapshot_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  host_id TEXT NOT NULL,
  settings TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',    -- open | ended
  created_ms INTEGER NOT NULL,
  started_ms INTEGER,
  ended_ms INTEGER,
  players INTEGER NOT NULL DEFAULT 0,
  result TEXT                             -- JSON, written once by the room when it ends
);
CREATE UNIQUE INDEX game_sessions_code ON game_sessions (code) WHERE status = 'open';
CREATE INDEX game_sessions_host ON game_sessions (host_id, created_ms);
CREATE INDEX game_sessions_created ON game_sessions (created_ms);
-- who a session's players are on the site: a signed-in phone, a team's member who said so, or an admin. Names only are
-- what the game itself knows; this is for the admin, who gives points from it (worker/src/games/rewards.js)
CREATE TABLE game_people (
  session_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  seat TEXT NOT NULL,                     -- the player or the team: places[].id of the session's result
  via TEXT NOT NULL,                      -- phone | admin
  at_ms INTEGER NOT NULL,
  by_admin TEXT,
  PRIMARY KEY (session_id, participant_id)
);
CREATE INDEX game_people_person ON game_people (participant_id);
