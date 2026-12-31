-- A private message from the servants to one member (owner 2026-12-31): in the site's bell while they are signed in,
-- by email, or both (worker/src/account/messages.js). Kept a year.
CREATE TABLE member_messages (
  id             TEXT PRIMARY KEY,
  participant_id TEXT NOT NULL,
  title          TEXT NOT NULL,
  body           TEXT NOT NULL,
  site           INTEGER NOT NULL,                 -- 1 = shown in the bell
  email          INTEGER NOT NULL,                 -- 1 = sent by email
  by             TEXT NOT NULL,
  by_name        TEXT,
  at_ms          INTEGER NOT NULL,
  seen_ms        INTEGER,                          -- the member opened the bell with it in
  words          TEXT,                             -- the email's own lines (JSON, see 0059)
  idem_key       TEXT NOT NULL UNIQUE
);
CREATE INDEX member_messages_p ON member_messages (participant_id, at_ms);
