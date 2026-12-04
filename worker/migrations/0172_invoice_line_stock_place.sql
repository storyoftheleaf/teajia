-- Schema only. Which storage place an invoice line's tea is taken from
-- (worker/src/stockPlaces.ts; Adrian, 2026-12-04). NULL: nobody chose one, so
-- the paid invoice takes it from the place holding the most and writes that
-- place here. Existing lines stay NULL.
ALTER TABLE invoice_line_items ADD COLUMN stock_place_id TEXT;
