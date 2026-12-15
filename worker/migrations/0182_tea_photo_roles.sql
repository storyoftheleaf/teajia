-- Which photo of a Curate tea is its label, its dry leaf and its cup
-- (Adrian, 2026-12-15: the photo strip as named places, Label, Dry leaf, Cup,
-- Other). A JSON object from photo URL to place; a photo with no place is
-- Other. New column only; no row is rewritten.
ALTER TABLE tea_compass_entries ADD COLUMN photo_roles TEXT;
