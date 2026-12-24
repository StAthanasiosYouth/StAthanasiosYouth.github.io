-- More than one Primary Admin (owner 2026-12-24): a Primary Admin gives the same full access to another admin.
-- role = 'primary' with promoted_by NULL is the original account: it can never be changed or removed.
-- promoted_by set: raised by that admin, and goes back to an ordinary admin the same way (its grants are kept).
ALTER TABLE admins ADD COLUMN promoted_by TEXT;
ALTER TABLE admins ADD COLUMN promoted_at INTEGER;
