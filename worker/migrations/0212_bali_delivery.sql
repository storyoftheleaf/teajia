-- Local orders only. Existing pickup, export and other sellers' invoices keep their terms.
-- The accepted fare stays in rupiah. The USD column is its accounting equivalent.
ALTER TABLE invoices ADD COLUMN bali_method TEXT CHECK (bali_method IS NULL OR bali_method IN ('gosend','pickup'));
ALTER TABLE invoices ADD COLUMN bali_rate REAL CHECK (bali_rate > 0);
ALTER TABLE invoices ADD COLUMN bali_subtotal_idr INTEGER CHECK (bali_subtotal_idr > 0);
ALTER TABLE invoices ADD COLUMN bali_fare_idr INTEGER CHECK (bali_fare_idr >= 0);
ALTER TABLE invoices ADD COLUMN bali_unavailable INTEGER NOT NULL DEFAULT 0 CHECK (bali_unavailable IN (0,1));

-- The protected invoice link, the operator and agent tools all use this ledger.
-- One payment is for the full confirmed local price. Repeated request IDs are
-- handled by the existing unique index. Never let two confirmations race.
CREATE TRIGGER IF NOT EXISTS bali_transfer_on_insert
BEFORE INSERT ON invoice_payments
WHEN EXISTS (
  SELECT 1 FROM invoices i WHERE i.id=NEW.invoice_id AND i.bali_method IS NOT NULL
    AND (i.account_id<>NEW.account_id OR i.status<>'Pending' OR i.deleted_at IS NOT NULL
      OR i.fulfillment_claim_token IS NOT NULL OR i.bali_fare_idr IS NULL OR NEW.currency IS NOT 'IDR'
      OR NEW.amount_original IS NOT (i.bali_subtotal_idr + i.bali_fare_idr)
      OR NEW.amount_usd IS NOT ROUND(i.shipping_cost_usd + (
           SELECT SUM(l.quantity*l.price_at_sale) FROM invoice_line_items l
           WHERE l.invoice_id=i.id AND l.account_id=i.account_id), 2)
      OR NOT (julianday(i.order_payment_deadline)>julianday('now'))
      OR i.order_payment_deadline IS NULL
      OR EXISTS (SELECT 1 FROM invoice_payments p WHERE p.invoice_id=i.id
        AND p.status IN ('claimed','confirmed') AND (NEW.request_id IS NULL OR p.request_id IS NOT NEW.request_id)))
)
BEGIN SELECT RAISE(ABORT, 'bali_transfer_conflict'); END;

CREATE TRIGGER IF NOT EXISTS bali_transfer_on_confirmation
BEFORE UPDATE OF status ON invoice_payments
WHEN NEW.status='confirmed' AND OLD.status<>'confirmed' AND EXISTS (
  SELECT 1 FROM invoices i WHERE i.id=NEW.invoice_id AND i.bali_method IS NOT NULL
    AND (i.status<>'Pending' OR i.deleted_at IS NOT NULL OR i.bali_fare_idr IS NULL
      OR NEW.currency IS NOT 'IDR' OR NEW.amount_original IS NOT (i.bali_subtotal_idr + i.bali_fare_idr)
      OR EXISTS (SELECT 1 FROM invoice_payments p WHERE p.invoice_id=i.id AND p.id<>NEW.id AND p.status='confirmed'))
)
BEGIN SELECT RAISE(ABORT, 'bali_transfer_conflict'); END;
