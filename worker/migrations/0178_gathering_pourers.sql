-- Schema only. The pour invite (Adrian, 2026-12-13): a host asks someone to
-- share their teas at a gathering. One row per person asked, reached by its
-- own link (token). The person answers once: yes with the window they will
-- be there ("sometime from 3 to 6"), or not this time. No existing row is
-- read or changed.
CREATE TABLE IF NOT EXISTS gathering_pourers (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  event_account_id TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  invited_by_user_id TEXT NOT NULL,
  invited_name TEXT,
  user_id TEXT,
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'yes', 'no', 'withdrawn')),
  arrive_from TEXT,
  arrive_until TEXT,
  needs TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  answered_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_gathering_pourers_event ON gathering_pourers(event_id, event_account_id);
CREATE INDEX IF NOT EXISTS idx_gathering_pourers_user ON gathering_pourers(user_id);
