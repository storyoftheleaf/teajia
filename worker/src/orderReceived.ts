/**
 * "It arrived": the buyer's own word on a sent order, from their order page or
 * from the invoice's own link. One write, the same answer on a repeat, and it
 * tells nobody. The caller has already said this person may speak for the order.
 */
type Received = { ok: true; receivedAt: string } | { ok: false; status: 404 | 409; error: string };

export async function markInvoiceReceived(env: { DB: D1Database }, accountId: string, invoiceId: string): Promise<Received> {
  const read = () => env.DB.prepare(
    `SELECT i.status, i.fulfilled_at, i.buyer_received_at,
            EXISTS(SELECT 1 FROM inquiries q WHERE q.converted_invoice_id = i.id AND LOWER(q.status) = 'shipped') AS said_sent
       FROM invoices i WHERE i.id = ? AND i.account_id = ? AND i.deleted_at IS NULL`,
  ).bind(invoiceId, accountId).first<{ status: string | null; fulfilled_at: string | null; buyer_received_at: string | null; said_sent: number }>();
  const invoice = await read();
  if (!invoice) return { ok: false, status: 404, error: 'Order not found' };
  if (invoice.buyer_received_at) return { ok: true, receivedAt: invoice.buyer_received_at };
  if (invoice.status === 'Void' || !(invoice.fulfilled_at || Number(invoice.said_sent) === 1)) {
    return { ok: false, status: 409, error: 'This order has not been sent yet.' };
  }
  const receivedAt = new Date().toISOString();
  const written = await env.DB.prepare(
    'UPDATE invoices SET buyer_received_at = ? WHERE id = ? AND account_id = ? AND buyer_received_at IS NULL',
  ).bind(receivedAt, invoiceId, accountId).run();
  // Said twice at once: the first word stands.
  if (written.meta.changes !== 1) return { ok: true, receivedAt: (await read())?.buyer_received_at ?? receivedAt };
  return { ok: true, receivedAt };
}

export function orderReceivedResponse(result: Received): Response {
  return result.ok
    ? Response.json({ received_at: result.receivedAt })
    : Response.json({ error: result.error }, { status: result.status });
}
