-- Teajia's iPhone app tells a person right away when something waits for
-- them in Your Table (Adrian, 2026-12-15: "inside the app you should get
-- alerts right away"). Each phone's Apple push token is kept against the
-- signed-in person; needs_you_seen gains when a thing was pushed, beside when
-- it was emailed. A new table and a new empty column; no row is rewritten.
CREATE TABLE IF NOT EXISTS push_devices (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  environment TEXT NOT NULL DEFAULT 'production' CHECK (environment IN ('production', 'sandbox')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_push_devices_user ON push_devices(user_id);

ALTER TABLE needs_you_seen ADD COLUMN pushed_at TEXT;
