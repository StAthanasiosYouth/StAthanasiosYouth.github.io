-- «دخول جديد لحسابك» says where, like Google's: the sign-in's network address and its rough place (from Cloudflare's
-- request data: city and country, never more exact). A known browser from a country this account never signed in from
-- also counts as new (a VPN, or someone with a copied session elsewhere). Rows go with the sessions (30 days after
-- they end, session.js). NULL on rows from before. Additive only.
ALTER TABLE account_sessions ADD COLUMN ip TEXT;
ALTER TABLE account_sessions ADD COLUMN country TEXT;
ALTER TABLE account_sessions ADD COLUMN place TEXT;
