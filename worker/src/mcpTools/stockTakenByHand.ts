/**
 * Settle a paid order whose goods already left the shelf by hand.
 *
 * Max's TJB-00008 (2026-11-29): Adrian counted the tea and pieces out of Stock
 * as he handed them over, then the Wise payment came. Confirming the payment
 * tried to take the stock again, found the teapot at 0 and stopped with
 * "stock needs attention", so the paid order could never be marked handed
 * over. This is the seller's word that nothing more should leave the shelf:
 * the shared paid-order step (`deductStockForPaidInvoice`) runs with
 * `takenByHand`, settling the order without moving stock a second time.
 */
import { agentName, str } from './curateIntake';
import type { ToolHandler, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope } from './tickets';
import { deductStockForPaidInvoice } from '../orderLifecycle';

type ByHandTicket = {
  kind: 'invoice:stock_taken_by_hand';
  accountId: string;
  userId: string;
  invoiceId: string;
  agent: string;
};

// Mirrors OWNER_TIERS in mcp.ts, which this folder cannot import (mcp.ts imports it).
const OWNER_TIERS = new Set(['platform_owner', 'account_owner']);

const settleStockTakenByHand: ToolHandler = async (env, auth, args) => {
  const id = str(args?.invoice_id, 100);
  const number = str(args?.invoice_number, 100);
  if (!id && !number) return { error: 'invoice_not_found', note: 'Give invoice_id or invoice_number.' };
  const invoice = await env.DB.prepare(
    `SELECT id, invoice_number, customer_name, status, payment_status, inventory_deducted, stock_exception
       FROM invoices WHERE account_id = ? AND deleted_at IS NULL AND ${id ? 'id = ?' : 'invoice_number = ?'}`,
  ).bind(auth.accountId, id ?? number).first<Record<string, any>>();
  if (!invoice) return { error: 'invoice_not_found' };
  if (Number(invoice.inventory_deducted) === 1) return { error: 'stock_already_settled', note: 'This order has already taken its stock.' };
  if (invoice.payment_status !== 'paid' || !['Draft', 'Pending'].includes(String(invoice.status))) {
    return { error: 'not_due', note: 'Only a fully paid order still waiting on its stock can be settled this way.' };
  }
  const lines = await env.DB.prepare(
    `SELECT COALESCE(l.custom_name, p.given_name, p.product_name, 'Item') AS name, l.quantity,
            CASE WHEN p.type = 'Teaware' THEN 'pieces' ELSE 'g' END AS unit
       FROM invoice_line_items l LEFT JOIN products p ON p.id = l.product_id AND p.account_id = l.account_id
      WHERE l.invoice_id = ? AND l.account_id = ?`,
  ).bind(invoice.id, auth.accountId).all<{ name: string; quantity: number; unit: string }>();

  const confirm = str(args?.confirm, 100);
  if (!confirm) {
    const ticket: ByHandTicket = {
      kind: 'invoice:stock_taken_by_hand', accountId: auth.accountId, userId: auth.userId,
      invoiceId: invoice.id, agent: agentName(args),
    };
    const token = await issueTicket(env, ticket, auth.tokenId);
    return previewEnvelope({
      action: 'settle_stock_taken_by_hand',
      invoice: { id: invoice.id, invoice_number: invoice.invoice_number, made_out_to: invoice.customer_name, stock_exception: invoice.stock_exception },
      lines: (lines.results ?? []).map(line => `${line.quantity} ${line.unit} ${line.name}`),
      note: 'These already left Stock by hand. The order is settled as paid and ready to mark handed over; no stock is taken again.',
    }, token);
  }

  const ticket = await consumeTicket<ByHandTicket, 'invoice:stock_taken_by_hand'>(env, confirm, 'invoice:stock_taken_by_hand', auth);
  if (!ticket || ticket.userId !== auth.userId || ticket.invoiceId !== invoice.id) return INVALID_TICKET;
  const stock = await deductStockForPaidInvoice(env, {
    accountId: auth.accountId, invoiceId: invoice.id, actorUserId: auth.userId,
    actorRole: OWNER_TIERS.has(auth.creatorTier) ? 'owner' : 'staff',
    actorEmail: auth.userEmail, takenByHand: true,
  });
  if (stock.state !== 'deducted') return { error: stock.reason ?? stock.state, note: 'Nothing changed. Preview again.' };
  return { committed: true, invoice_number: invoice.invoice_number, next: 'Mark it handed over (shipped) when the buyer has it.' };
};

export const stockTakenByHandTools: ToolModule = {
  area: 'invoice-stock-by-hand',
  defs: [
    {
      name: 'settle_stock_taken_by_hand', scope: 'stock:write',
      description: 'For a fully paid order whose teas and pieces were already counted out of Stock by hand (so confirming payment found too little stock): settle it as paid and ready to hand over without taking stock again. Two steps: read the preview, confirm only after the owner agrees.',
      inputSchema: {
        type: 'object',
        properties: {
          invoice_id: { type: 'string' },
          invoice_number: { type: 'string', description: 'e.g. TJB-00008, used if invoice_id is omitted.' },
          agent: { type: 'string' },
          confirm: { type: 'string' },
        },
        additionalProperties: false,
      },
    },
  ],
  handlers: { settle_stock_taken_by_hand: settleStockTakenByHand },
};
