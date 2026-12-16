-- Schema only. "Write it now" on a tea with no About this tea (its Tea Wisdom
-- entry): Adrian (2026-12-16) wants List in Shop to wait for the writing, but
-- starting the writing must be one tap, "rather than waiting forever". A tap
-- leaves a request here; the writing agents read it (wisdom_entry_requests on
-- the connector), write and ship the entry, and list the tea when he asked
-- them to. One new table; no existing row is read or changed.
CREATE TABLE IF NOT EXISTS wisdom_entry_requests (
  account_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  requested_by TEXT,
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  list_when_ready INTEGER NOT NULL DEFAULT 1,
  done_at TEXT,
  PRIMARY KEY (account_id, product_id)
);
CREATE INDEX IF NOT EXISTS idx_wisdom_entry_requests_open ON wisdom_entry_requests(account_id, done_at);
