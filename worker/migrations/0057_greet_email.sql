-- «الأعياد» by email too (owner 2026-12-31): the admin's choice per feast and per message; off unless chosen.
ALTER TABLE greet_rules ADD COLUMN email INTEGER;                        -- 1 = this feast goes by email too
ALTER TABLE greet_notes ADD COLUMN email INTEGER NOT NULL DEFAULT 0;     -- this one was sent by email too
ALTER TABLE greet_notes ADD COLUMN mails INTEGER NOT NULL DEFAULT 0;     -- to how many members
