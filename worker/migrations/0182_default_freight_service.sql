-- The service a tea with no service of its own travels by, for pricing
-- (Adrian, 2026-12-15: "Always assume that traveling is at the price per ship,
-- unless I quote it at air cost"). NULL keeps the shop's per-kilo rate.
-- Adds a column only; no row is rewritten.
ALTER TABLE accounts ADD COLUMN default_freight_service_id TEXT;
