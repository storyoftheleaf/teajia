-- A tea bought outside an order (noted in Curate) can carry its parcel's
-- tracking number, as an order does. Adds a column; no row is changed.
ALTER TABLE curate_receipt_proposals ADD COLUMN tracking_number TEXT;
