-- Points a Primary Admin gave or took by hand (owner 2026-12-29): they stay usable outside the service's age, where
-- every other point is frozen (worker/src/points/wallet.js). Also marks an order paid from them, and its refund.
-- Additive: older code ignores the column.
ALTER TABLE points_ledger ADD COLUMN always_open INTEGER NOT NULL DEFAULT 0;
UPDATE points_ledger SET always_open = 1 WHERE kind = 'manual' AND ref IS NULL AND actor IN (SELECT email FROM admins WHERE role = 'primary');
