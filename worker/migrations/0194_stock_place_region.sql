-- Where each stock place is in the world (Adrian, 2026-12-16: shipping "has to
-- be connected to the logistics routes and where the tea physically is").
-- A region id from shared/shipRegions.ts (bali, australia, china, hongkong,
-- taiwan); it names the lanes that leave the place (data/logistics/lanes,
-- `<region>-<destination>`). NULL means nobody has said yet.
-- Schema only: no existing row changes.
ALTER TABLE stock_places ADD COLUMN region TEXT;
