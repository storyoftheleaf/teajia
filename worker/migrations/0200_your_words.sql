-- Schema only. The page where all your words about teas are read together.
-- Adrian (2026-12-23): "when selecting the things that I like to use in the
-- notes, it just highlights them and keeps them highlighted to know these are
-- relevant." One row holds the highlights of one piece of writing, for one person.
CREATE TABLE IF NOT EXISTS word_highlights (
  account_id TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  piece_id   TEXT NOT NULL,
  marks      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, user_id, piece_id)
);

-- A note that asks for something to be done rather than saying something about
-- the tea: 1 practical, 0 words, empty while nobody has said which.
ALTER TABLE notes ADD COLUMN practical INTEGER;
