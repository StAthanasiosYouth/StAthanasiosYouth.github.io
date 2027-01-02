-- How many times the Android app was downloaded from its page (worker/src/app/android.js, owner 2027-01-02): one row a
-- version's file a Cairo day. Numbers only, nothing about who. The app's own updates are not counted.
CREATE TABLE app_downloads (
  day   TEXT NOT NULL,
  file  TEXT NOT NULL,
  n     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, file)
) WITHOUT ROWID;
