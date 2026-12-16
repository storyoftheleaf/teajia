-- What is always true for a guest arriving at a tea space (shoes off, no
-- scent): one quiet line on its public page (Adrian, 2026-12-15). Schema only.
ALTER TABLE tea_space_pages ADD COLUMN before_words TEXT;
