-- A merged or deleted vendor gives its V number back (Adrian, 2026-11-29:
-- "make sure that we are not skipping around numbers"). A merged duplicate
-- is the same shop as the card it joined, so its number is a hole; the next
-- new vendor takes it (lowest free, migration 0164). An archived vendor
-- keeps its number, since it can come back as itself. Undoing a merge gives
-- the vendor the lowest free number again.
--
-- This migration deletes rows: the V codes of vendors already merged or
-- deleted. On 29 Nov 2026 that was V24 (Lao Tong Zhi, merged into V36) and
-- V35 (a second card, merged into V17); their teas already moved with them.

DELETE FROM curate_vendor_short_codes
 WHERE vendor_id IN (SELECT id FROM customers WHERE merged_into_id IS NOT NULL OR deleted_at IS NOT NULL);

CREATE TRIGGER IF NOT EXISTS short_code_vendor_merged AFTER UPDATE OF merged_into_id, deleted_at ON customers
WHEN NEW.merged_into_id IS NOT NULL OR NEW.deleted_at IS NOT NULL
BEGIN
  DELETE FROM curate_vendor_short_codes WHERE vendor_id = NEW.id;
END;

CREATE TRIGGER IF NOT EXISTS short_code_vendor_unmerged AFTER UPDATE OF merged_into_id, deleted_at ON customers
WHEN NEW.merged_into_id IS NULL AND NEW.deleted_at IS NULL
 AND (OLD.merged_into_id IS NOT NULL OR OLD.deleted_at IS NOT NULL)
 AND NEW.account_id IS NOT NULL AND (NEW.type = 'supplier'
  OR EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(NEW.tags) THEN NEW.tags ELSE '[]' END) WHERE value = 'vendor'))
 AND NOT EXISTS (SELECT 1 FROM curate_vendor_short_codes c WHERE c.vendor_id = NEW.id)
BEGIN
  INSERT OR IGNORE INTO curate_vendor_short_codes (vendor_id, account_id, code)
  VALUES (NEW.id, NEW.account_id,
          'V' || COALESCE(
            (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers WHERE account_id = NEW.account_id AND n = 1)),
            (SELECT MIN(u.n) + 1 FROM curate_used_vendor_numbers u WHERE u.account_id = NEW.account_id
                AND NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers v WHERE v.account_id = NEW.account_id AND v.n = u.n + 1))));
END;
