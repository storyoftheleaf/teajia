-- Schema only. When a note's words went into the tea's writing. Adrian
-- (2026-12-22): "How does it know that I left a note and it needs to be
-- integrated?" A voice or typed note with no used_at is still waiting. Empty on
-- every existing note: none has been marked as used before.
ALTER TABLE notes ADD COLUMN used_at TEXT;
