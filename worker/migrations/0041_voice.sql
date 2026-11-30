-- «صوتك يهمنا» moves into the main site (docs/VOICE-MOVE-PLAN.md): the messages live here instead of the
-- Apps Script Sheet. One row per message (the old app sent one item at a time). An anonymous message keeps no
-- name and no phone; the sender's IP is never stored. Additive; nothing is public while VOICE_MODULE = '0'.
-- Rollback: VOICE_MODULE = '0' (the page then says the service is closed; the old app can be served again).
CREATE TABLE voice_messages (
  id                 TEXT PRIMARY KEY,            -- vm-…
  ref                TEXT NOT NULL UNIQUE,        -- VOICE-YYYYMMDD-HHMMSS-XXXXXXXX (the old app's Submission ID shape)
  request_key        TEXT UNIQUE,                 -- the page's key: a resend answers the first reply
  type               TEXT NOT NULL,               -- suggestion | complaint | contact | followup | prayer | positive | participate
  created_ms         INTEGER NOT NULL,
  identity           TEXT,                        -- anonymous | named (suggestion, positive)
  sender_name        TEXT,
  sender_phone       TEXT,                        -- 01XXXXXXXXX
  wants_contact      TEXT,                        -- yes | no (complaint, prayer)
  contact_method     TEXT,                        -- whatsapp | call | visit | any
  contact_address    TEXT,
  person_name        TEXT,
  person_phone       TEXT,
  person_area        TEXT,
  person_details     TEXT,
  person_consent     TEXT,                        -- yes | not-sure
  participation_area TEXT,
  message            TEXT,
  status             TEXT NOT NULL DEFAULT 'new', -- new | seen | done | archived
  note               TEXT,                        -- the servants' own note
  handled_by         TEXT,
  handled_ms         INTEGER,
  source             TEXT NOT NULL DEFAULT 'site' -- site | sheet (imported from the old app)
);
CREATE INDEX voice_messages_by_time ON voice_messages (created_ms DESC);
CREATE INDEX voice_messages_by_status ON voice_messages (status, created_ms DESC);

INSERT INTO settings (key, value, updated_at, updated_by) VALUES ('VOICE_MODULE', '0', 0, 'migration')
  ON CONFLICT(key) DO NOTHING;
