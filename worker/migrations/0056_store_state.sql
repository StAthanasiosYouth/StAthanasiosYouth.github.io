-- May this account order from the store? (owner 2026-12-29) NULL = by the service's age, 'allowed' | 'blocked' = a Primary
-- Admin's own choice. Apart from whether the points are open (eligibility_override): both must say yes for an order.
-- Replaces the rule of 0055: points_ledger.always_open is no longer read or written. Additive: older code ignores it.
ALTER TABLE participants ADD COLUMN store_state TEXT;
