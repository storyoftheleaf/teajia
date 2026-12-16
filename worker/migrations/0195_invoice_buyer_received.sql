-- Schema only. The buyer's own word that a sent order reached them ("It
-- arrived" on their order page; Adrian, 2026-12-16). One nullable column; no
-- existing row is read or changed. A sent order with no word leaves the
-- buyer's Coming up by itself two weeks after it was sent (deriveOrderJourney).
ALTER TABLE invoices ADD COLUMN buyer_received_at TEXT;
