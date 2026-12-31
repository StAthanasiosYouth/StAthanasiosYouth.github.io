-- Every line of a greeting's email can be the admin's own (owner 2026-12-31): JSON { subject, kicker, hello, button, sign, by },
-- only the lines that differ from the first ones (notify/templates.js mailWords); {الاسم} is the member's first name.
ALTER TABLE greet_rules ADD COLUMN words TEXT;
ALTER TABLE greet_notes ADD COLUMN words TEXT;
