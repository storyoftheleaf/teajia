-- Remove automatic numbers that can no longer identify a vendor in their shop.
DELETE FROM curate_vendor_short_codes
 WHERE NOT EXISTS (
   SELECT 1 FROM customers
    WHERE id = curate_vendor_short_codes.vendor_id
      AND account_id = curate_vendor_short_codes.account_id
      AND merged_into_id IS NULL AND deleted_at IS NULL
 );

-- A saved alias still belongs to its profile. It is usable only while that
-- vendor is present and another vendor does not already hold that number.
-- Archived vendors are still present. Undoing a merge exposes the saved alias
-- again if no other vendor took the number in the meantime.
CREATE VIEW curate_vendor_code_aliases AS
SELECT p.account_id, p.vendor_id, NULLIF(TRIM(p.vendor_code), '') AS code
  FROM curate_vendor_profiles p
  JOIN customers c ON c.id = p.vendor_id AND c.account_id = p.account_id
 WHERE c.merged_into_id IS NULL AND c.deleted_at IS NULL
   AND NOT EXISTS (
     SELECT 1 FROM curate_vendor_short_codes sc
      WHERE sc.account_id = p.account_id AND sc.vendor_id <> p.vendor_id
        AND UPPER(sc.code) = UPPER(TRIM(p.vendor_code))
   );

DROP VIEW curate_used_vendor_numbers;
CREATE VIEW curate_used_vendor_numbers AS
SELECT account_id, CAST(substr(code, 2) AS INTEGER) AS n
  FROM curate_vendor_short_codes
 WHERE UPPER(code) GLOB 'V[1-9]*' AND substr(code, 2) NOT GLOB '*[^0-9]*'
UNION
SELECT account_id, CAST(substr(code, 2) AS INTEGER) AS n
  FROM curate_vendor_code_aliases
 WHERE UPPER(code) GLOB 'V[1-9]*' AND substr(code, 2) NOT GLOB '*[^0-9]*';

-- Both the People delete action and MCP vendor removal delete the contact row.
CREATE TRIGGER short_code_vendor_deleted AFTER DELETE ON customers
BEGIN
  DELETE FROM curate_vendor_short_codes WHERE vendor_id = OLD.id AND account_id = OLD.account_id;
END;

-- Every allocator writes through this table. A stale tea link or tag edit
-- must not let a missing, merged, or deleted contact take a number again.
CREATE TRIGGER short_code_vendor_requires_contact BEFORE INSERT ON curate_vendor_short_codes
WHEN NOT EXISTS (
  SELECT 1 FROM customers
   WHERE id = NEW.vendor_id AND account_id = NEW.account_id
     AND merged_into_id IS NULL AND deleted_at IS NULL
)
BEGIN
  SELECT RAISE(IGNORE);
END;
