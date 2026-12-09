/**
 * Which storage place each invoice line's tea comes from (Adrian, 2026-12-04).
 *
 * Each tea line quietly says "from The shop": the place chosen on the line, or
 * else the place holding the most of that tea (`placeHoldingMost`). One tap
 * changes it while the invoice has not taken its stock yet. The paid invoice
 * then takes the tea from that place (`deductStockForPaidInvoice` in
 * orderLifecycle.ts) and writes the place on the line, so a void puts it back
 * there. Customers never see any of it: these routes are Manage's only.
 */
import { listStockPlaces, placeHoldingMost, readStockSplit, stockColumn } from './stockPlaces';

type Json = (body: unknown, status?: number) => Response;

export async function readInvoiceStockPlaces(db: D1Database, accountId: string, invoiceId: string, json: Json) {
  const invoice = await db.prepare('SELECT id, inventory_deducted FROM invoices WHERE id = ? AND account_id = ? AND deleted_at IS NULL')
    .bind(invoiceId, accountId).first<{ id: string; inventory_deducted: number | null }>();
  if (!invoice) return json({ error: 'Invoice not found' }, 404);
  const places = await listStockPlaces(db, accountId);
  const rows = await db.prepare(`SELECT ili.id, ili.product_id, ili.quantity, ili.stock_place_id,
      COALESCE(p.given_name, p.product_name, ili.custom_name) AS name, p.type, p.stock_grams, p.quantity_units
    FROM invoice_line_items ili
    JOIN products p ON p.id = ili.product_id AND p.account_id = ili.account_id
    WHERE ili.invoice_id = ? AND ili.account_id = ? ORDER BY ili.rowid`).bind(invoiceId, accountId).all();
  const lines = [];
  for (const row of (rows.results ?? []) as any[]) {
    const column = stockColumn(row.type);
    const split = places.length ? await readStockSplit(db, accountId, String(row.product_id), Number(row[column] || 0), places) : null;
    const chosen = row.stock_place_id && places.some(place => place.id === row.stock_place_id) ? String(row.stock_place_id) : null;
    lines.push({
      line_id: String(row.id),
      product_id: String(row.product_id),
      name: row.name ? String(row.name) : 'Tea',
      quantity: Number(row.quantity),
      unit: column === 'stock_grams' ? 'g' : 'unit',
      place_id: chosen ?? (split ? placeHoldingMost(split) : null),
      chosen: Boolean(chosen),
      at: split ? split.places.map(at => ({ place_id: at.place_id, amount: at.amount })) : [],
    });
  }
  return json({
    invoice_id: invoice.id,
    taken: Number(invoice.inventory_deducted) === 1,
    places: places.map(place => ({ id: place.id, name: place.name })),
    lines,
  });
}

export async function chooseInvoiceLinePlace(db: D1Database, accountId: string, invoiceId: string, lineId: string, body: unknown, json: Json) {
  const placeId = typeof (body as any)?.place_id === 'string' && (body as any).place_id.trim() ? String((body as any).place_id).trim() : null;
  const claimAvailable = `(fulfillment_claim_token IS NULL OR fulfillment_claimed_at IS NULL
    OR fulfillment_claimed_at < datetime('now', '-5 minutes'))`;
  const readInvoice = () => db.prepare(`SELECT inventory_deducted, status, ${claimAvailable} AS claim_available
    FROM invoices WHERE id = ? AND account_id = ? AND deleted_at IS NULL`)
    .bind(invoiceId, accountId).first<{ inventory_deducted: number | null; status: string | null; claim_available: number }>();
  const refusal = (invoice: Awaited<ReturnType<typeof readInvoice>>) => {
    if (!invoice) return json({ error: 'Invoice not found' }, 404);
    if (Number(invoice.inventory_deducted) === 1 || invoice.status === 'Void') {
      return json({ error: 'This invoice no longer accepts a stock place change.', code: 'already_taken' }, 409);
    }
    if (!invoice.claim_available) {
      return json({ error: 'The invoice is being updated. Check its stock place and try again.', code: 'invoice_stock_place_busy' }, 409);
    }
    return null;
  };

  const unavailable = refusal(await readInvoice());
  if (unavailable) return unavailable;
  if (placeId && !(await listStockPlaces(db, accountId)).some(place => place.id === placeId)) return json({ error: 'Stock place not found' }, 404);
  const updated = await db.prepare(`UPDATE invoice_line_items SET stock_place_id = ?
    WHERE id = ? AND invoice_id = ? AND account_id = ? AND product_id IS NOT NULL
      AND EXISTS (SELECT 1 FROM invoices WHERE id = ? AND account_id = ? AND deleted_at IS NULL
        AND status IS NOT 'Void' AND COALESCE(inventory_deducted, 0) = 0 AND ${claimAvailable})`)
    .bind(placeId, lineId, invoiceId, accountId, invoiceId, accountId).run();
  if (!Number(updated.meta?.changes || 0)) {
    return refusal(await readInvoice()) ?? json({ error: 'Invoice line not found' }, 404);
  }
  return readInvoiceStockPlaces(db, accountId, invoiceId, json);
}
