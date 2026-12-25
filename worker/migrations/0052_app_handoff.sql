-- The Android app signs in with the site's own sign-in (docs/APP-PLAN.md): one row per «ادخل التطبيق بحسابي».
-- Lives two minutes, used once. Additive, forward-only.
CREATE TABLE app_handoffs (
  code_hash      TEXT PRIMARY KEY,      -- SHA-256 of the one-time code; the code itself is never kept
  challenge      TEXT NOT NULL,         -- base64url SHA-256 of the secret only the asking app holds (PKCE)
  participant_id TEXT NOT NULL,
  session_id     TEXT NOT NULL,         -- the site's sign-in that said yes: ended meanwhile = no app sign-in
  pw_version     INTEGER NOT NULL,
  created_ms     INTEGER NOT NULL,
  expires_ms     INTEGER NOT NULL
);
CREATE INDEX app_handoffs_expires ON app_handoffs (expires_ms);
