-- Schema only. A proposal for one client's tea space, drafted from a talk with
-- them (worker/src/clientProposals.ts). The talk itself is never stored. A
-- proposal is read by its client only while link_token holds its private link.
CREATE TABLE IF NOT EXISTS client_proposals (
  id                 TEXT PRIMARY KEY,
  account_id         TEXT NOT NULL,
  created_by_user_id TEXT NOT NULL,
  client_name        TEXT NOT NULL,
  title              TEXT NOT NULL,
  body_json          TEXT NOT NULL,
  version            INTEGER NOT NULL DEFAULT 1,
  link_token         TEXT UNIQUE,
  shared_at          TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_client_proposals_account ON client_proposals(account_id, updated_at);
