-- The plant and the place a tea comes from, as picked facts on the Curate tea
-- (Adrian, 2026-12-15: a mother tree, its age, gushu and the mountain "make the
-- teas cost much more ... it needs to sit somewhere in a better place"). Each
-- fact carries who stands behind it: the seller's word until checked. New
-- columns only; no row is rewritten.
ALTER TABLE tea_compass_entries ADD COLUMN plant_kind TEXT CHECK (plant_kind IS NULL OR plant_kind IN ('mother_tree', 'single_bush', 'old_tree', 'wild', 'garden'));
ALTER TABLE tea_compass_entries ADD COLUMN plant_kind_source TEXT CHECK (plant_kind_source IS NULL OR plant_kind_source IN ('seller', 'checked'));
ALTER TABLE tea_compass_entries ADD COLUMN plant_age_years INTEGER CHECK (plant_age_years IS NULL OR plant_age_years > 0);
ALTER TABLE tea_compass_entries ADD COLUMN plant_age_source TEXT CHECK (plant_age_source IS NULL OR plant_age_source IN ('seller', 'checked'));
ALTER TABLE tea_compass_entries ADD COLUMN place_mountain TEXT;
ALTER TABLE tea_compass_entries ADD COLUMN place_mountain_source TEXT CHECK (place_mountain_source IS NULL OR place_mountain_source IN ('seller', 'checked'));
