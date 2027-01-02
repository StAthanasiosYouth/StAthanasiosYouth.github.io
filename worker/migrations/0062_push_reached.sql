-- Which device got which message (owner 2027-01-02), so a message sent again goes only to those it did not reach, and one
-- who turned notifications on later gets it by itself while it still holds (worker/src/push/reach.js).
-- ref: the bell item's id or the greet_notes id. ok 0 = tried, not taken yet.
CREATE TABLE push_reached (
  ref       TEXT NOT NULL,
  device_id TEXT NOT NULL,
  ok        INTEGER NOT NULL,
  platform  TEXT NOT NULL DEFAULT 'web',
  at_ms     INTEGER NOT NULL,
  PRIMARY KEY (ref, device_id)
) WITHOUT ROWID;
CREATE INDEX push_reached_device ON push_reached (device_id);

-- the last day a message by hand still means something (a cancelled meeting's own day); NULL = its usual three days
ALTER TABLE greet_notes ADD COLUMN until_day TEXT;
-- to whole groups: 'eligible', 'guest', 'servant', with commas between. NULL = everyone, or chosen one by one
ALTER TABLE greet_notes ADD COLUMN groups TEXT;

-- what went before this table: every device that was there then counts as reached, so nobody hears it twice
INSERT INTO push_reached (ref, device_id, ok, platform, at_ms)
  SELECT s.ref, d.id, 1, d.platform, s.at FROM (SELECT ref, MIN(started_ms) AS at FROM push_sends WHERE audience = 'public' AND status = 'sent'
    AND (instr(ref, ':') = 0 OR ref LIKE 'greet:%') AND started_ms > (CAST(strftime('%s', 'now') AS INTEGER) - 864000) * 1000 GROUP BY ref) s
  JOIN push_devices d ON d.audience = 'public' AND d.created_ms < s.at;
