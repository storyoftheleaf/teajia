-- The plant and the place reach the tea's shop record (Adrian, 2026-12-15: a
-- mother tree, its age and the mountain "make the teas cost much more"), so the
-- tea page and its writing can say them, attributed while the seller's word.
-- The Curate tea is where they are picked (0180); its shop record follows it:
-- copied when the tea is promoted, and kept in step by the trigger below when
-- the Curate tea's facts change. New columns only; no existing row is rewritten.
ALTER TABLE products ADD COLUMN plant_kind TEXT CHECK (plant_kind IS NULL OR plant_kind IN ('mother_tree', 'single_bush', 'old_tree', 'wild', 'garden'));
ALTER TABLE products ADD COLUMN plant_kind_source TEXT CHECK (plant_kind_source IS NULL OR plant_kind_source IN ('seller', 'checked'));
ALTER TABLE products ADD COLUMN plant_age_years INTEGER CHECK (plant_age_years IS NULL OR plant_age_years > 0);
ALTER TABLE products ADD COLUMN plant_age_source TEXT CHECK (plant_age_source IS NULL OR plant_age_source IN ('seller', 'checked'));
ALTER TABLE products ADD COLUMN place_mountain TEXT;
ALTER TABLE products ADD COLUMN place_mountain_source TEXT CHECK (place_mountain_source IS NULL OR place_mountain_source IN ('seller', 'checked'));

CREATE TRIGGER IF NOT EXISTS curate_plant_place_to_product
AFTER UPDATE OF plant_kind, plant_kind_source, plant_age_years, plant_age_source, place_mountain, place_mountain_source ON tea_compass_entries
BEGIN
  UPDATE products SET
    plant_kind = NEW.plant_kind, plant_kind_source = NEW.plant_kind_source,
    plant_age_years = NEW.plant_age_years, plant_age_source = NEW.plant_age_source,
    place_mountain = NEW.place_mountain, place_mountain_source = NEW.place_mountain_source
  WHERE account_id = NEW.account_id AND (source_compass_entry_id = NEW.id OR id = NEW.draft_product_id);
END;
