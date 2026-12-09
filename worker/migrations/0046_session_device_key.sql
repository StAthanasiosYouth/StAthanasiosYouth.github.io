-- «دخول حسابك من جهاز جديد»: the device label alone ('Windows Chrome') can't tell two browsers on one computer apart,
-- so a second Chromium browser or a private window never counted as new. Each browser now keeps a random id of its own
-- (localStorage); only its SHA-256 is stored here. NULL on rows from before this change. Additive only.
ALTER TABLE account_sessions ADD COLUMN device_key TEXT;
CREATE INDEX IF NOT EXISTS account_sessions_pkey ON account_sessions (participant_id, device_key);
