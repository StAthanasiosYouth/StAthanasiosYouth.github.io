-- Stage 01 (owner): a companion in a group booking may be linked to their own existing account.
-- The booker types the companion's email (optional). Only an existing, verified, active account is ever matched; no
-- account is created and nothing links until the account's owner confirms from the emailed one-time link.
-- Additive only.
CREATE TABLE IF NOT EXISTS booking_companions (
  id             TEXT PRIMARY KEY,                  -- bc-xxxxxxxx (the one-time link signs this id)
  booking_id     TEXT NOT NULL,
  idx            INTEGER NOT NULL,                  -- the person's place in bookings.participants (1 = first companion)
  name           TEXT NOT NULL,                     -- as the booker typed it
  participant_id TEXT NOT NULL,                     -- the existing account the email matched
  status         TEXT NOT NULL DEFAULT 'invited',   -- invited | linked | declined
  expires_ms     INTEGER NOT NULL,                  -- the link's end
  created_ms     INTEGER NOT NULL,
  linked_ms      INTEGER,
  UNIQUE (booking_id, participant_id)
);
CREATE INDEX IF NOT EXISTS booking_companions_pid ON booking_companions (participant_id, status);
CREATE INDEX IF NOT EXISTS booking_companions_booking ON booking_companions (booking_id, status);
