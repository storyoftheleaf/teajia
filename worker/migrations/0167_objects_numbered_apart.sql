-- 0167: objects (teaware) are numbered apart from teas (Adrian, 2026-11-29:
-- "they should get object instead of tea ... if it's not for T, it doesn't
-- belong in the T section"). A vendor's teas read V13T1, V13T2...; its
-- objects V13O1, V13O2... Each side has its own counter, scope 'object:'.

DROP TRIGGER IF EXISTS short_code_tea_insert;
DROP TRIGGER IF EXISTS short_code_tea_vendor_change;

CREATE TRIGGER short_code_tea_insert AFTER INSERT ON tea_compass_entries
WHEN NEW.vendor_tea_number IS NULL AND NEW.account_id IS NOT NULL
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')) IS NOT NULL
BEGIN
  INSERT INTO curate_code_counters (account_id, scope, last_number)
  VALUES (NEW.account_id, (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), 1)
  ON CONFLICT(account_id, scope) DO UPDATE SET last_number = last_number + 1;
  UPDATE tea_compass_entries SET vendor_tea_number = (
    SELECT last_number FROM curate_code_counters
     WHERE account_id = NEW.account_id
       AND scope = (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')))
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
  VALUES (NEW.account_id, (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), 1)
  ON CONFLICT(account_id, scope) DO UPDATE SET last_number = last_number + 1;
  UPDATE tea_compass_entries SET vendor_tea_number = (
    SELECT last_number FROM curate_code_counters
     WHERE account_id = NEW.account_id
       AND scope = (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')))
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

-- A piece moved between tea and teaware takes the next number on its new
-- side (Adrian, 2026-11-29: objects count apart from teas), unless the same
-- write set the number itself (an undo), and not in the same write that moved
-- its vendor (that trigger already numbered it on the right side).
CREATE TRIGGER IF NOT EXISTS short_code_tea_category_change AFTER UPDATE OF category ON tea_compass_entries
WHEN NEW.account_id IS NOT NULL
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')) IS NOT NULL
 AND (COALESCE(NEW.category, 'tea') = 'teaware') IS NOT (COALESCE(OLD.category, 'tea') = 'teaware')
 AND COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, ''))
     IS COALESCE(NULLIF(OLD.linked_customer_id, ''), NULLIF(OLD.vendor_id, ''))
 AND NEW.vendor_tea_number IS OLD.vendor_tea_number
BEGIN
  INSERT INTO curate_code_counters (account_id, scope, last_number)
  VALUES (NEW.account_id, (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')), 1)
  ON CONFLICT(account_id, scope) DO UPDATE SET last_number = last_number + 1;
  UPDATE tea_compass_entries SET vendor_tea_number = (
    SELECT last_number FROM curate_code_counters
     WHERE account_id = NEW.account_id
       AND scope = (CASE WHEN NEW.category = 'teaware' THEN 'object:' ELSE 'tea:' END) || COALESCE(NULLIF(NEW.linked_customer_id, ''), NULLIF(NEW.vendor_id, '')))
   WHERE id = NEW.id;
END;

-- Objects already numbered as teas take object numbers 1, 2, 3... per vendor,
-- oldest first. Their old T numbers are not handed out again. Rerunning finds
-- every object already counted and changes nothing.
UPDATE tea_compass_entries
   SET vendor_tea_number = (
     SELECT x.rn FROM (
       SELECT id, ROW_NUMBER() OVER (
         PARTITION BY account_id, COALESCE(NULLIF(linked_customer_id, ''), NULLIF(vendor_id, ''))
         ORDER BY created_at, id) AS rn
         FROM tea_compass_entries
        WHERE category = 'teaware' AND account_id IS NOT NULL
          AND COALESCE(NULLIF(linked_customer_id, ''), NULLIF(vendor_id, '')) IS NOT NULL) x
      WHERE x.id = tea_compass_entries.id)
 WHERE category = 'teaware' AND account_id IS NOT NULL
   AND COALESCE(NULLIF(linked_customer_id, ''), NULLIF(vendor_id, '')) IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM curate_code_counters c
                    WHERE c.account_id = tea_compass_entries.account_id
                      AND c.scope = 'object:' || COALESCE(NULLIF(tea_compass_entries.linked_customer_id, ''), NULLIF(tea_compass_entries.vendor_id, '')));

INSERT INTO curate_code_counters (account_id, scope, last_number)
SELECT account_id, 'object:' || COALESCE(NULLIF(linked_customer_id, ''), NULLIF(vendor_id, '')), MAX(vendor_tea_number)
  FROM tea_compass_entries
 WHERE category = 'teaware' AND account_id IS NOT NULL AND vendor_tea_number IS NOT NULL
   AND COALESCE(NULLIF(linked_customer_id, ''), NULLIF(vendor_id, '')) IS NOT NULL
 GROUP BY account_id, COALESCE(NULLIF(linked_customer_id, ''), NULLIF(vendor_id, ''))
ON CONFLICT(account_id, scope) DO UPDATE SET last_number = MAX(last_number, excluded.last_number);
