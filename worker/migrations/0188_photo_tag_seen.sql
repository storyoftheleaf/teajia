-- Schema only. A person tagged in a guest's photograph hears of it in Your
-- Table's Needs you (Adrian, 2026-12-15: tags show at once, and people may
-- miss them). `seen_at` is when the tagged person looked, so the ask leaves.
-- No existing row is read or changed.
ALTER TABLE sit_photo_tags ADD COLUMN seen_at TEXT;
