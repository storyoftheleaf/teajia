import type { SqliteD1 } from './sqliteD1';

/**
 * Keep the real acceptance, seller, 24-hour hold and lines from the fixture.
 * Older accepted orders left shipping open while the buyer paid for tea.
 * New requests can no longer reach that state via a customer or staff action.
 */
export function restoreLegacyShipping(db: SqliteD1, id: string) {
  const result = db.sqlite.prepare(`
    UPDATE invoices SET shipping_quote_status='requested', shipping_quote_revision=0
    WHERE id=? AND status='Pending' AND shipping_cost_usd=0 AND order_payment_deadline IS NOT NULL
  `).run(id);
  if (result.changes !== 1) throw new Error('Expected an accepted zero-shipping fixture');
}
