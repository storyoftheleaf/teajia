-- Schema only. An evening its host put on the Tea table (Adrian, 2026-12-24:
-- "this is how we get posts"). A table that goes by its link stays that way;
-- recap_posted_at opens its recap alone, by the host's own tap, and clearing it
-- closes the recap again. posted_at is one photograph the host chose for it.
ALTER TABLE events ADD COLUMN recap_posted_at TEXT;
ALTER TABLE table_photos ADD COLUMN posted_at TEXT;
