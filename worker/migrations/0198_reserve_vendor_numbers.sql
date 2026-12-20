-- A supplier's V number stays reserved after merge, deletion or archive.
-- Keep 0166's restore trigger for older contacts with no surviving assignment.
-- DDL only. Existing assignments, including any later reissue, stay in place.
DROP TRIGGER IF EXISTS short_code_vendor_merged;
DROP VIEW IF EXISTS curate_used_vendor_numbers;

-- 0155 allocated V1 through last_number consecutively. Its vendor counter
-- stopped advancing at 0164. Also reserve the two Bali releases documented
-- by 0166, even if that shop's early counter is no longer present.
CREATE VIEW curate_used_vendor_numbers AS
WITH RECURSIVE issued(account_id, n) AS (
  SELECT account_id, last_number FROM curate_code_counters
   WHERE scope = 'vendor' AND last_number > 0
  UNION ALL
  SELECT account_id, n - 1 FROM issued WHERE n > 1
)
SELECT account_id, n FROM issued
UNION SELECT 'acc_teajia_bali', 24
UNION SELECT 'acc_teajia_bali', 35
UNION
SELECT account_id, CAST(substr(code, 2) AS INTEGER) AS n
  FROM curate_vendor_short_codes
 WHERE UPPER(code) GLOB 'V[1-9]*' AND substr(code, 2) NOT GLOB '*[^0-9]*'
UNION
SELECT account_id, CAST(substr(TRIM(vendor_code), 2) AS INTEGER) AS n
  FROM curate_vendor_profiles
 WHERE UPPER(TRIM(vendor_code)) GLOB 'V[1-9]*' AND substr(TRIM(vendor_code), 2) NOT GLOB '*[^0-9]*';

-- A typed V code cannot claim an issued number. Allow a vendor's own
-- generated number and edits that leave an existing alias untouched.
CREATE TRIGGER vendor_number_on_profile_insert BEFORE INSERT ON curate_vendor_profiles
WHEN UPPER(TRIM(NEW.vendor_code)) GLOB 'V[1-9]*' AND substr(TRIM(NEW.vendor_code), 2) NOT GLOB '*[^0-9]*'
 AND EXISTS (SELECT 1 FROM curate_used_vendor_numbers WHERE account_id = NEW.account_id AND n = CAST(substr(TRIM(NEW.vendor_code), 2) AS INTEGER))
 AND NOT EXISTS (SELECT 1 FROM curate_vendor_short_codes WHERE account_id = NEW.account_id AND vendor_id = NEW.vendor_id AND code = UPPER(TRIM(NEW.vendor_code)))
 AND NOT EXISTS (SELECT 1 FROM curate_vendor_profiles WHERE account_id = NEW.account_id AND vendor_id = NEW.vendor_id AND UPPER(TRIM(vendor_code)) = UPPER(TRIM(NEW.vendor_code)))
BEGIN
  SELECT RAISE(ABORT, 'Vendor number is reserved');
END;

CREATE TRIGGER vendor_number_on_profile_change BEFORE UPDATE OF vendor_code, vendor_id, account_id ON curate_vendor_profiles
WHEN UPPER(TRIM(NEW.vendor_code)) GLOB 'V[1-9]*' AND substr(TRIM(NEW.vendor_code), 2) NOT GLOB '*[^0-9]*'
 AND (NEW.account_id <> OLD.account_id OR NEW.vendor_id <> OLD.vendor_id OR UPPER(TRIM(NEW.vendor_code)) IS NOT UPPER(TRIM(OLD.vendor_code)))
 AND EXISTS (SELECT 1 FROM curate_used_vendor_numbers WHERE account_id = NEW.account_id AND n = CAST(substr(TRIM(NEW.vendor_code), 2) AS INTEGER))
 AND NOT EXISTS (SELECT 1 FROM curate_vendor_short_codes WHERE account_id = NEW.account_id AND vendor_id = NEW.vendor_id AND code = UPPER(TRIM(NEW.vendor_code)))
BEGIN
  SELECT RAISE(ABORT, 'Vendor number is reserved');
END;
