-- Meeting attendance by QR. Additive, forward-only.
-- is_servant: this account belongs to a servant (scans, earns no points). Not participants.servant, which is
-- the free text naming the servant who follows this person.
ALTER TABLE participants ADD COLUMN is_servant INTEGER NOT NULL DEFAULT 0;
-- the fixed code inside the member's QR: random, made the first time they open it, never changed
ALTER TABLE participants ADD COLUMN att_code TEXT;
CREATE UNIQUE INDEX participants_att_code ON participants (att_code) WHERE att_code IS NOT NULL;

CREATE TABLE attendance (
  id             TEXT PRIMARY KEY,              -- att-…
  day            TEXT NOT NULL,                 -- YYYY-MM-DD, Cairo
  participant_id TEXT NOT NULL,
  by_id          TEXT,                          -- the servant's account; NULL = an admin
  by_admin       TEXT,                          -- the admin's email; NULL = a servant
  via            TEXT NOT NULL,                 -- scan | name | admin
  scanned_ms     INTEGER NOT NULL,              -- when the servant scanned, also when it was sent later
  received_ms    INTEGER NOT NULL,              -- when the server got it
  UNIQUE (day, participant_id)
);
CREATE INDEX attendance_p ON attendance (participant_id, day);

-- the meeting's weekday: 0 = Sunday … 6 = Saturday
INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES ('attendance_weekday', '0', 0);
