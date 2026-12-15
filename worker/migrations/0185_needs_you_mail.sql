-- Emails about what waits on a person (Adrian, 2026-12-15): the first ask
-- goes out right away, anything new in the next hour waits and goes into one
-- note, and nothing is sent while the person sits at a table. "If you have 16
-- slots, you're going to get 16 emails. Is this kind of off?"
--
-- needs_you_seen: each waiting thing once per person, by a stable key
-- ('seat:<attendee>', 'photo:<offer>', ...), and when it went into an email.
-- needs_you_mail: when the person was last written to, and whether they want
-- these emails at all. New tables only; no row is rewritten.
CREATE TABLE IF NOT EXISTS needs_you_seen (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  emailed_at TEXT,
  PRIMARY KEY (user_id, item_key)
);
CREATE INDEX IF NOT EXISTS idx_needs_you_seen_unsent ON needs_you_seen(user_id) WHERE emailed_at IS NULL;

CREATE TABLE IF NOT EXISTS needs_you_mail (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_sent_at TEXT,
  email TEXT NOT NULL DEFAULT 'now' CHECK (email IN ('now', 'never'))
);
