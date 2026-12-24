-- Schema only. What a guest does on the table's thank-you link, with or
-- without an account (Adrian, 2026-12-24): says they would come again, keeps
-- the table in their account, adds photographs. The id is a random secret held
-- on the guest's own device; nobody else is ever answered it.
CREATE TABLE IF NOT EXISTS table_thanks_guests (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES events(id),
  account_id TEXT NOT NULL REFERENCES accounts(id),
  user_id TEXT REFERENCES users(id),
  name TEXT,
  phone TEXT,
  come_again INTEGER NOT NULL DEFAULT 0,
  kept_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_table_thanks_guests_event ON table_thanks_guests(event_id, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_table_thanks_guests_user ON table_thanks_guests(event_id, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_table_thanks_guests_person ON table_thanks_guests(user_id) WHERE user_id IS NOT NULL;
-- A photograph with a guest_id was added by that guest and shows on the page
-- only once the host says so (shown_at). may_post is the guest's own yes to
-- its being shown in public.
ALTER TABLE table_photos ADD COLUMN guest_id TEXT REFERENCES table_thanks_guests(id);
ALTER TABLE table_photos ADD COLUMN shown_at TEXT;
ALTER TABLE table_photos ADD COLUMN may_post INTEGER NOT NULL DEFAULT 0;
