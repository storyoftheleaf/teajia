-- Schema only. One thank-you for a whole table, by one link anyone from the
-- table may open without an account (Adrian, 2026-12-24: "we need to build
-- this and work it out"). approved_at is the host's yes: while it is empty the
-- link opens nothing.
CREATE TABLE IF NOT EXISTS table_thanks (
  event_id TEXT PRIMARY KEY REFERENCES events(id),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  code TEXT NOT NULL UNIQUE,
  approved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- The host's own photographs of the table. The bytes sit in the private
-- bucket and are served only through the approved thank-you or to the host.
CREATE TABLE IF NOT EXISTS table_photos (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  object_key TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_table_photos_event ON table_photos(event_id, position);
