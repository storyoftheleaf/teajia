-- Remove the receipt test supplier and everything under it (Adrian,
-- 2026-12-01: "remove receipt test supplier and all inside").
--
-- "Receipt Test Supplier 181615" was made by receipt tests on 18 and 19 Nov
-- 2026. It holds three cancelled purchases, their receipts and lines, two
-- test arrivals of 100 g each (both already counted back out to 0), and
-- three archived Draft products with no stock. No real tea is involved.
--
-- This migration deletes rows. Every delete names the exact ids and also
-- requires the test markers (the supplier name, "TEST ONLY" in the tea name,
-- archived, no stock), so on any database where those rows differ it does
-- nothing. A test product anything real points at (an invoice line, a
-- tasting, a photograph) is left in place rather than failing the deploy.

-- Logistics never touched these purchases; cleared in case a test did.
DELETE FROM logistics_studio_receipts WHERE ledger_id IN (SELECT id FROM stock_ledger WHERE product_id IN (SELECT id FROM products WHERE id IN ('holding_acc_teajia_bali_edf193ef-0f66-4342-a83e-61aec07588be',
   'holding_acc_teajia_bali_36055270-6207-43ea-98ea-2a15157b6c26',
   'holding_acc_teajia_bali_76e193ed-aacb-4df9-8c4d-3934cf6a143f')
   AND vendor = 'Receipt Test Supplier 181615' AND product_name LIKE '%TEST ONLY%'
   AND status = 'Archived' AND COALESCE(stock_grams, 0) = 0
   AND NOT EXISTS (SELECT 1 FROM products o WHERE o.personal_offer_source_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM event_tea_menu x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM invoice_line_items x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_photographs x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_tasting_shares x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_tea_covers x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM product_impressions x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM restock_requests x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM sales_settlements x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM tasting_note_candidates x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM tasting_session_teas x WHERE x.product_id = products.id)));
DELETE FROM logistics_shipment_lines WHERE purchase_id IN (SELECT id FROM purchase_orders WHERE id IN ('3fabd121-b067-4f9c-8687-388bdb549bbe',
   '6fb79558-22a3-40ec-a534-449dd2d4474d',
   '72ca0489-1518-4bbd-aba9-ad2f886377c6')
   AND vendor_name = 'Receipt Test Supplier 181615' AND status = 'cancelled');
DELETE FROM purchase_logistics WHERE purchase_id IN (SELECT id FROM purchase_orders WHERE id IN ('3fabd121-b067-4f9c-8687-388bdb549bbe',
   '6fb79558-22a3-40ec-a534-449dd2d4474d',
   '72ca0489-1518-4bbd-aba9-ad2f886377c6')
   AND vendor_name = 'Receipt Test Supplier 181615' AND status = 'cancelled');

-- The three cancelled purchases.
DELETE FROM purchase_orders WHERE id IN (SELECT id FROM purchase_orders WHERE id IN ('3fabd121-b067-4f9c-8687-388bdb549bbe',
   '6fb79558-22a3-40ec-a534-449dd2d4474d',
   '72ca0489-1518-4bbd-aba9-ad2f886377c6')
   AND vendor_name = 'Receipt Test Supplier 181615' AND status = 'cancelled');

-- Their receipts and receipt lines.
DELETE FROM curate_import_receipts WHERE inventory_receipt_id IN (SELECT id FROM inventory_receipts WHERE id IN ('po_3fabd121-b067-4f9c-8687-388bdb549bbe',
   'po_6fb79558-22a3-40ec-a534-449dd2d4474d',
   'po_72ca0489-1518-4bbd-aba9-ad2f886377c6')
   AND vendor_name = 'Receipt Test Supplier 181615');
UPDATE inventory_receipt_lines SET source_movement_id = NULL WHERE id IN (SELECT id FROM inventory_receipt_lines WHERE receipt_id IN (SELECT id FROM inventory_receipts WHERE id IN ('po_3fabd121-b067-4f9c-8687-388bdb549bbe',
   'po_6fb79558-22a3-40ec-a534-449dd2d4474d',
   'po_72ca0489-1518-4bbd-aba9-ad2f886377c6')
   AND vendor_name = 'Receipt Test Supplier 181615'));
DELETE FROM inventory_receipt_lines WHERE receipt_id IN (SELECT id FROM inventory_receipts WHERE id IN ('po_3fabd121-b067-4f9c-8687-388bdb549bbe',
   'po_6fb79558-22a3-40ec-a534-449dd2d4474d',
   'po_72ca0489-1518-4bbd-aba9-ad2f886377c6')
   AND vendor_name = 'Receipt Test Supplier 181615');
DELETE FROM inventory_receipts WHERE id IN (SELECT id FROM inventory_receipts WHERE id IN ('po_3fabd121-b067-4f9c-8687-388bdb549bbe',
   'po_6fb79558-22a3-40ec-a534-449dd2d4474d',
   'po_72ca0489-1518-4bbd-aba9-ad2f886377c6')
   AND vendor_name = 'Receipt Test Supplier 181615')
   AND NOT EXISTS (SELECT 1 FROM purchase_orders o WHERE o.receipt_id = inventory_receipts.id);

-- The test arrivals and their count-backs, then the three test products.
DELETE FROM curate_receipt_proposals WHERE product_id IN (SELECT id FROM products WHERE id IN ('holding_acc_teajia_bali_edf193ef-0f66-4342-a83e-61aec07588be',
   'holding_acc_teajia_bali_36055270-6207-43ea-98ea-2a15157b6c26',
   'holding_acc_teajia_bali_76e193ed-aacb-4df9-8c4d-3934cf6a143f')
   AND vendor = 'Receipt Test Supplier 181615' AND product_name LIKE '%TEST ONLY%'
   AND status = 'Archived' AND COALESCE(stock_grams, 0) = 0
   AND NOT EXISTS (SELECT 1 FROM products o WHERE o.personal_offer_source_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM event_tea_menu x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM invoice_line_items x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_photographs x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_tasting_shares x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_tea_covers x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM product_impressions x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM restock_requests x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM sales_settlements x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM tasting_note_candidates x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM tasting_session_teas x WHERE x.product_id = products.id));
DELETE FROM stock_ledger WHERE product_id IN (SELECT id FROM products WHERE id IN ('holding_acc_teajia_bali_edf193ef-0f66-4342-a83e-61aec07588be',
   'holding_acc_teajia_bali_36055270-6207-43ea-98ea-2a15157b6c26',
   'holding_acc_teajia_bali_76e193ed-aacb-4df9-8c4d-3934cf6a143f')
   AND vendor = 'Receipt Test Supplier 181615' AND product_name LIKE '%TEST ONLY%'
   AND status = 'Archived' AND COALESCE(stock_grams, 0) = 0
   AND NOT EXISTS (SELECT 1 FROM products o WHERE o.personal_offer_source_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM event_tea_menu x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM invoice_line_items x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_photographs x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_tasting_shares x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_tea_covers x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM product_impressions x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM restock_requests x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM sales_settlements x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM tasting_note_candidates x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM tasting_session_teas x WHERE x.product_id = products.id));
DELETE FROM product_stock_places WHERE product_id IN (SELECT id FROM products WHERE id IN ('holding_acc_teajia_bali_edf193ef-0f66-4342-a83e-61aec07588be',
   'holding_acc_teajia_bali_36055270-6207-43ea-98ea-2a15157b6c26',
   'holding_acc_teajia_bali_76e193ed-aacb-4df9-8c4d-3934cf6a143f')
   AND vendor = 'Receipt Test Supplier 181615' AND product_name LIKE '%TEST ONLY%'
   AND status = 'Archived' AND COALESCE(stock_grams, 0) = 0
   AND NOT EXISTS (SELECT 1 FROM products o WHERE o.personal_offer_source_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM event_tea_menu x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM invoice_line_items x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_photographs x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_tasting_shares x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_tea_covers x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM product_impressions x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM restock_requests x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM sales_settlements x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM tasting_note_candidates x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM tasting_session_teas x WHERE x.product_id = products.id));
DELETE FROM products WHERE id IN (SELECT id FROM products WHERE id IN ('holding_acc_teajia_bali_edf193ef-0f66-4342-a83e-61aec07588be',
   'holding_acc_teajia_bali_36055270-6207-43ea-98ea-2a15157b6c26',
   'holding_acc_teajia_bali_76e193ed-aacb-4df9-8c4d-3934cf6a143f')
   AND vendor = 'Receipt Test Supplier 181615' AND product_name LIKE '%TEST ONLY%'
   AND status = 'Archived' AND COALESCE(stock_grams, 0) = 0
   AND NOT EXISTS (SELECT 1 FROM products o WHERE o.personal_offer_source_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM event_tea_menu x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM invoice_line_items x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_photographs x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_tasting_shares x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM member_tea_covers x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM product_impressions x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM restock_requests x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM sales_settlements x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM tasting_note_candidates x WHERE x.product_id = products.id)
   AND NOT EXISTS (SELECT 1 FROM tasting_session_teas x WHERE x.product_id = products.id));
