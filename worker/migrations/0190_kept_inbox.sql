-- Schema only. A transit inbox for what Adrian shares in talks with Claude
-- (Adrian, 2026-12-16: AR Create keeps and shapes what he shares; Teajia shows
-- it). Cloud threads cannot reach AR Create on his Mac, so they leave his words,
-- photo and film links here; AR Create pulls them and marks each taken, after
-- which only the trace remains. An untaken entry is never deleted.
-- ar_handoffs traces every piece AR Create hands to Teajia back to its source.
-- Two new tables; no existing row is read or changed.
CREATE TABLE IF NOT EXISTS kept_inbox (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('words', 'chat', 'photo', 'film', 'link')),
  words TEXT,
  media_url TEXT,
  about_json TEXT NOT NULL DEFAULT '[]',
  said_where TEXT,
  said_at TEXT,
  kept_by_token TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  taken_at TEXT,
  ar_source_id TEXT,
  ar_source_hash TEXT
);
CREATE INDEX IF NOT EXISTS idx_kept_inbox_waiting ON kept_inbox(user_id, taken_at, created_at);

CREATE TABLE IF NOT EXISTS ar_handoffs (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  teajia_kind TEXT NOT NULL,
  teajia_id TEXT NOT NULL,
  ar_source_id TEXT NOT NULL,
  ar_source_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ar_handoffs_teajia ON ar_handoffs(teajia_kind, teajia_id);
CREATE INDEX IF NOT EXISTS idx_ar_handoffs_source ON ar_handoffs(ar_source_id);
