-- Schema only. A small question about the shop's own records that only its
-- owner can answer (what does this wrapper say, raw or ripe). Adrian
-- (2026-12-24): "There should be a spot inside of the your table that has me
-- handle these rather than here." An agent leaves the question, the owner
-- answers it on Your Table, an agent puts the answer into the record and
-- closes it. One new table; no existing row is read or changed.
CREATE TABLE IF NOT EXISTS record_questions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  product_id TEXT,
  about TEXT NOT NULL,
  question TEXT NOT NULL,
  why TEXT,
  options TEXT NOT NULL DEFAULT '[]',
  when_answered TEXT,
  asked_at TEXT NOT NULL DEFAULT (datetime('now')),
  answer TEXT,
  answered_by TEXT,
  answered_at TEXT,
  closed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_record_questions_open ON record_questions(account_id, closed_at, answered_at);
