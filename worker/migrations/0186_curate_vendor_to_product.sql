-- A Curate tea's vendor follows it to its shop record (Adrian, 2026-12-15:
-- "it gets added in any place that needs to get added"). Picking the seller's
-- face on a tea that is already in Stock left the Stock record with no vendor,
-- so the shop, low stock and reorder never knew whose tea it was. From now on
-- a change of vendor on the Curate tea reaches its Stock record, unless that
-- record was given a different vendor of its own by hand.
-- A trigger only; no existing row is rewritten here.
CREATE TRIGGER IF NOT EXISTS curate_vendor_to_product
AFTER UPDATE OF vendor_id, linked_customer_id ON tea_compass_entries
WHEN COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')) IS NOT NULL
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, ''))
     IS NOT COALESCE(NULLIF(OLD.linked_customer_id, ''), NULLIF(OLD.vendor_id, ''))
BEGIN
  UPDATE products SET
    updated_at = datetime('now'),
    vendor_id = COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')),
    vendor = COALESCE((SELECT c.name FROM customers c WHERE c.id = COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')) AND c.account_id = NEW.account_id), vendor)
  WHERE account_id = NEW.account_id
    AND (source_compass_entry_id = NEW.id OR id = NEW.draft_product_id)
    AND (vendor_id IS NULL OR vendor_id = '' OR vendor_id = COALESCE(NULLIF(OLD.linked_customer_id, ''), NULLIF(OLD.vendor_id, '')));
END;
