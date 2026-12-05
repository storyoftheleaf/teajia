-- Schema only. Hosting a table at someone else's tea space (Adrian,
-- 2026-12-05: "If someone would want to host an event at one of my spaces,
-- they could also do that"; the owner says yes each time). One row per table
-- made at another person's space: the table waits, unseen, until the space's
-- owner says yes. No existing row is read or changed.
CREATE TABLE IF NOT EXISTS tea_space_asks (
  id TEXT PRIMARY KEY,
  space_id TEXT NOT NULL,
  space_account_id TEXT NOT NULL,
  event_id TEXT NOT NULL UNIQUE,
  event_account_id TEXT NOT NULL,
  host_user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'asked' CHECK (status IN ('asked', 'yes', 'no', 'withdrawn')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  answered_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_tea_space_asks_owner ON tea_space_asks(space_account_id, status);
