-- Vendor numbers fill from the bottom (Adrian, 2026-11-29): "make sure
-- there's no holes earlier in the list". A new vendor now takes the lowest
-- V number nobody holds, instead of the next one after the highest ever
-- handed out. A number still held by anyone, archived vendors included, or
-- typed by hand on a vendor page (curate_vendor_profiles.vendor_code), is
-- never given again, so one V code always means one vendor.
--
-- Schema only: the four triggers from 0155 are replaced and no row changes.
-- Tea numbers within a vendor are untouched (they still count up per vendor).

CREATE VIEW IF NOT EXISTS curate_used_vendor_numbers AS
SELECT account_id, CAST(substr(code, 2) AS INTEGER) AS n
  FROM curate_vendor_short_codes
 WHERE UPPER(code) GLOB 'V[1-9]*' AND substr(code, 2) NOT GLOB '*[^0-9]*'
UNION
SELECT account_id, CAST(substr(TRIM(vendor_code), 2) AS INTEGER) AS n
  FROM curate_vendor_profiles
 WHERE UPPER(TRIM(vendor_code)) GLOB 'V[1-9]*' AND substr(TRIM(vendor_code), 2) NOT GLOB '*[^0-9]*';

DROP TRIGGER IF EXISTS short_code_tea_insert;
DROP TRIGGER IF EXISTS short_code_tea_vendor_change;
DROP TRIGGER IF EXISTS short_code_vendor_insert;
DROP TRIGGER IF EXISTS short_code_vendor_tagged;

-- A new tea with a vendor takes the next number for that vendor, and its
-- vendor gets the lowest free V code if it has none.
CREATE TRIGGER short_code_tea_insert AFTER INSERT ON tea_compass_entries
WHEN NEW.vendor_tea_number IS NULL AND NEW.account_id IS NOT NULL
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')) IS NOT NULL
BEGIN
  INSERT INTO curate_code_counters (account_id, scope, last_number)
  VALUES (NEW.account_id, 'tea:' || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), 1)
  ON CONFLICT(account_id, scope) DO UPDATE SET last_number = last_number + 1;
  UPDATE tea_compass_entries SET vendor_tea_number = (
    SELECT last_number FROM curate_code_counters
     WHERE account_id = NEW.account_id
       AND scope = 'tea:' || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')))
   WHERE id = NEW.id;
  INSERT OR IGNORE INTO curate_vendor_short_codes (vendor_id, account_id, code)
  SELECT COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), NEW.account_id,
         'V' || COALESCE(
           (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers WHERE account_id = NEW.account_id AND n = 1)),
           (SELECT MIN(u.n) + 1 FROM curate_used_vendor_numbers u WHERE u.account_id = NEW.account_id
               AND NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers v WHERE v.account_id = NEW.account_id AND v.n = u.n + 1)))
   WHERE NOT EXISTS (SELECT 1 FROM curate_vendor_short_codes c
                      WHERE c.vendor_id = COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')));
END;

-- A tea moved to another vendor (or given its first vendor) takes that
-- vendor's next number, unless the same write set the number itself (an undo).
CREATE TRIGGER short_code_tea_vendor_change AFTER UPDATE OF vendor_id, linked_customer_id ON tea_compass_entries
WHEN NEW.account_id IS NOT NULL
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')) IS NOT NULL
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, ''))
     IS NOT COALESCE(NULLIF(OLD.linked_customer_id, ''), NULLIF(OLD.vendor_id, ''))
 AND NEW.vendor_tea_number IS OLD.vendor_tea_number
BEGIN
  INSERT INTO curate_code_counters (account_id, scope, last_number)
  VALUES (NEW.account_id, 'tea:' || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), 1)
  ON CONFLICT(account_id, scope) DO UPDATE SET last_number = last_number + 1;
  UPDATE tea_compass_entries SET vendor_tea_number = (
    SELECT last_number FROM curate_code_counters
     WHERE account_id = NEW.account_id
       AND scope = 'tea:' || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')))
   WHERE id = NEW.id;
  INSERT OR IGNORE INTO curate_vendor_short_codes (vendor_id, account_id, code)
  SELECT COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), NEW.account_id,
         'V' || COALESCE(
           (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers WHERE account_id = NEW.account_id AND n = 1)),
           (SELECT MIN(u.n) + 1 FROM curate_used_vendor_numbers u WHERE u.account_id = NEW.account_id
               AND NOT EXISTS (SELECT 1 FROM curate_used_vendor_numbers v WHERE v.account_id = NEW.account_id AND v.n = u.n + 1)))
   WHERE NOT EXISTS (SELECT 1 FROM curate_vendor_short_codes c
                      WHERE c.vendor_id = COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')));
END;

-- A new vendor contact, or a contact newly tagged vendor, gets the lowest free V code.
CREATE TRIGGER short_code_vendor_insert AFTER INSERT ON customers
WHEN NEW.account_id IS NOT NULL AND (NEW.type = 'supplier'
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

CREATE TRIGGER short_code_vendor_tagged AFTER UPDATE OF tags, type ON customers
WHEN NEW.account_id IS NOT NULL AND (NEW.type = 'supplier'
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
