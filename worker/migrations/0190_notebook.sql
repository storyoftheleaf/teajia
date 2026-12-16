-- Schema only. One place that keeps whatever a person shares, whole: their
-- words, a passage of a talk with Claude, a photograph, a film, a link
-- (Adrian, 2026-12-16: "the content creation machine and preservation of what
-- it is I'm sharing"). Each entry keeps the original and says what it is about
-- (a tea, a person, a space, a sit, a place) and, later, what it became on the
-- site. Private to the person who kept it. A new table; no row is read or changed.
CREATE TABLE IF NOT EXISTS notebook_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('words', 'chat', 'photo', 'film', 'link')),
  words TEXT,
  media_url TEXT,
  source TEXT NOT NULL DEFAULT 'assistant' CHECK (source IN ('assistant', 'voice', 'phone', 'site')),
  source_label TEXT,
  source_url TEXT,
  about_json TEXT NOT NULL DEFAULT '[]',
  said_at TEXT,
  became_kind TEXT,
  became_ref TEXT,
  became_at TEXT,
  kept_by_token TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notebook_user_created ON notebook_entries(user_id, created_at DESC);
