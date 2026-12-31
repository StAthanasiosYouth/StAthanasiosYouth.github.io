-- A message by hand goes to the site (notification and bell), by email, or both (owner 2027-01-01). 0 = by email only.
ALTER TABLE greet_notes ADD COLUMN site INTEGER NOT NULL DEFAULT 1;
-- NULL = to everyone; a number = to that many chosen members only: in their own bell (member_messages), no push, not in
-- the public bell.
ALTER TABLE greet_notes ADD COLUMN chosen INTEGER;
