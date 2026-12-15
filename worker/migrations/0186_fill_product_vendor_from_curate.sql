-- Fill the seller on shop records that have none, from the Curate tea they came
-- from (Adrian, 2026-12-15, "Yes, fill the missing ones"). 0185 carries every
-- vendor change from now on; this catches the records made before it, like the
-- aged Dancong whose Curate tea names V1 Huang Wei while its Stock record named
-- nobody. Only a record with no vendor id is touched, only when its Curate tea
-- names exactly one seller, and only with a seller that exists in this account.
-- The vendor name is filled only where the record had no name of its own.
UPDATE products SET
  updated_at = datetime('now'),
  vendor_id = (
    SELECT MIN(COALESCE(NULLIF(e.linked_customer_id, ''), NULLIF(e.vendor_id, '')))
    FROM tea_compass_entries e
    WHERE e.account_id = products.account_id
      AND (e.id = products.source_compass_entry_id OR e.draft_product_id = products.id)
  ),
  vendor = CASE WHEN products.vendor IS NULL OR TRIM(products.vendor) = '' THEN (
    SELECT c.name FROM customers c
    WHERE c.account_id = products.account_id AND c.id = (
      SELECT MIN(COALESCE(NULLIF(e.linked_customer_id, ''), NULLIF(e.vendor_id, '')))
      FROM tea_compass_entries e
      WHERE e.account_id = products.account_id
        AND (e.id = products.source_compass_entry_id OR e.draft_product_id = products.id)
    )
  ) ELSE products.vendor END
WHERE (products.vendor_id IS NULL OR products.vendor_id = '')
  AND (
    SELECT COUNT(DISTINCT COALESCE(NULLIF(e.linked_customer_id, ''), NULLIF(e.vendor_id, '')))
    FROM tea_compass_entries e
    WHERE e.account_id = products.account_id
      AND (e.id = products.source_compass_entry_id OR e.draft_product_id = products.id)
  ) = 1
  AND EXISTS (
    SELECT 1 FROM customers c
    WHERE c.account_id = products.account_id AND c.id = (
      SELECT MIN(COALESCE(NULLIF(e.linked_customer_id, ''), NULLIF(e.vendor_id, '')))
      FROM tea_compass_entries e
      WHERE e.account_id = products.account_id
        AND (e.id = products.source_compass_entry_id OR e.draft_product_id = products.id)
    )
  );
