-- Huang Wei keeps V1, HangJia takes V27 (Adrian, 2026-11-29, chose on the card
-- "Who keeps V1, Huang Wei or HangJia?"). Before: HangJia held V1 underneath
-- and Huang Wei showed V1 only because it was typed by hand over his V27, so
-- "V1" found both. After: each holds one number, and Huang Wei's typed V1 is
-- cleared because his own number now says it. Two rows in one shop, each
-- guarded by its current value so a rerun or another shop changes nothing.
-- Huang Wei's teas stay V1T1 to V1T8; HangJia's teas are shelf teas with no T codes.

UPDATE curate_vendor_short_codes SET code = 'V27-swap'
 WHERE account_id = 'acc_teajia_bali' AND vendor_id = '0e3a7a3e-7218-4231-b05e-8c31f01bc7b9' AND code = 'V27'
   AND EXISTS (SELECT 1 FROM curate_vendor_short_codes WHERE account_id = 'acc_teajia_bali' AND vendor_id = '1556fb16-9e08-4345-aa5c-3f614b9841f2' AND code = 'V1');
UPDATE curate_vendor_short_codes SET code = 'V27'
 WHERE account_id = 'acc_teajia_bali' AND vendor_id = '1556fb16-9e08-4345-aa5c-3f614b9841f2' AND code = 'V1'
   AND EXISTS (SELECT 1 FROM curate_vendor_short_codes WHERE account_id = 'acc_teajia_bali' AND vendor_id = '0e3a7a3e-7218-4231-b05e-8c31f01bc7b9' AND code = 'V27-swap');
UPDATE curate_vendor_short_codes SET code = 'V1'
 WHERE account_id = 'acc_teajia_bali' AND vendor_id = '0e3a7a3e-7218-4231-b05e-8c31f01bc7b9' AND code = 'V27-swap';
UPDATE curate_vendor_profiles SET vendor_code = NULL
 WHERE account_id = 'acc_teajia_bali' AND vendor_id = '0e3a7a3e-7218-4231-b05e-8c31f01bc7b9' AND TRIM(vendor_code) = 'V1'
   AND EXISTS (SELECT 1 FROM curate_vendor_short_codes WHERE account_id = 'acc_teajia_bali' AND vendor_id = '0e3a7a3e-7218-4231-b05e-8c31f01bc7b9' AND code = 'V1');
