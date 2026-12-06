-- Schema only. Whose space a tea space is, when it is a house of its own
-- (Adrian, 2026-12-06: the Intaaya retreat's tea temple, which Teajia set up),
-- with links to that house's own site, and what Teajia brought to it. Adds
-- nullable columns; no existing row is read or changed.
ALTER TABLE tea_space_pages ADD COLUMN keeper TEXT;
ALTER TABLE tea_space_pages ADD COLUMN keeper_links TEXT NOT NULL DEFAULT '[]';
ALTER TABLE tea_space_pages ADD COLUMN teajia TEXT;
