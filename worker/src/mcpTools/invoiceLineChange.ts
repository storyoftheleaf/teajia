/**
 * Change one line of an invoice in place: its amount, its price, or both.
 *
 * Adrian, 2026-12-18, after an agent voided TJB-00015 and wrote TJB-00016 to
 * correct one price (he had already sent Alex the first link): "If I shift
 * something about the invoice, don't recreate an invoice, just modify it."
 *
 * So a correction keeps the invoice, its number and the pay link already in
 * the customer's hands. The link reads the amount owed when it is opened, so
 * the customer sees the corrected total on the same link.
 *
 * Stock follows the line. When this invoice already took that tea out of stock
 * (make_invoice does, as a sale against the invoice), the difference goes out
 * as a further sale or comes back as a return, against the same invoice. When
 * it took nothing (a draft written from outside counted stock), stock is left
 * alone, as the invoice was.
 *
 * Only while no money has arrived and the invoice is not void. A Pending
 * invoice still holding stock for the buyer keeps its hold per line, so it is
 * changed in Manage, whose editor rewrites the hold; this tool says so.
 */
import { agentName, str } from './curateIntake';
import { invoiceForEdit } from './invoiceForEdit';
import { describeLineChange } from '../invoiceEdit';
import { linesOf } from './invoiceLines';
import type { ToolEnv, ToolHandler, ToolModule } from './registry';
import { consumeTicket, INVALID_TICKET, issueTicket, previewEnvelope } from './tickets';

type Row = Record<string, any>;
type ChangeTicket = {
  kind: 'invoice:change_line';
  accountId: string;
  userId: string;
  invoiceId: string;
  lineId: string;
  quantity: number;
  price: number;
  agent: string;
};

const cents = (n: number) => Math.round(n * 100) / 100;

/** The new amount and price per unit asked for, worked out from the line. */
export function plannedLine(
  line: { quantity: number; price_at_sale: number },
  args: { quantity?: unknown; price_per_unit_usd?: unknown; line_total_usd?: unknown },
): { quantity: number; price: number } | { error: string; note: string } {
  const quantity = args.quantity === undefined || args.quantity === null ? line.quantity : Number(args.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) return { error: 'quantity_invalid', note: 'Give a quantity above zero.' };
  const hasPrice = args.price_per_unit_usd !== undefined && args.price_per_unit_usd !== null;
  const hasTotal = args.line_total_usd !== undefined && args.line_total_usd !== null;
  if (hasPrice && hasTotal) return { error: 'price_twice', note: 'Give price_per_unit_usd or line_total_usd, not both.' };
  let price = line.price_at_sale;
  if (hasPrice) price = Number(args.price_per_unit_usd);
  // A whole-line price ("the cake for $65") is kept to the cent on the line's total.
  if (hasTotal) price = Number(args.line_total_usd) / quantity;
  if (!Number.isFinite(price) || price < 0) return { error: 'price_invalid', note: 'Give a price of zero or more.' };
  if (quantity === line.quantity && price === line.price_at_sale) return { error: 'nothing_to_change', note: 'Give a new quantity, price_per_unit_usd or line_total_usd.' };
  return { quantity, price };
}

async function refusal(env: ToolEnv, accountId: string, invoice: Row): Promise<Row | null> {
  const status = String(invoice.status ?? '');
  if (['Void', 'Cancelled'].includes(status)) return { error: 'invoice_void', note: 'This invoice is void. Change the live invoice instead.' };
  if (invoice.payment_status === 'paid') return { error: 'invoice_paid', note: 'This invoice is paid; its lines stay as paid.' };
  if (invoice.fulfillment_claim_token) return { error: 'invoice_busy', note: 'The invoice is being changed elsewhere. Try again in a moment.' };
  if (status === 'Pending' && !Number(invoice.inventory_deducted)) {
    return { error: 'invoice_holds_stock', note: 'This invoice holds stock for the buyer. Change its lines in Manage, Sales, with the pencil, which moves the hold too.' };
  }
  const held = await env.DB.prepare('SELECT 1 FROM stock_holds WHERE invoice_id = ? AND account_id = ? LIMIT 1').bind(invoice.id, accountId).first<Row>();
  if (held) return { error: 'invoice_holds_stock', note: 'This invoice holds stock for the buyer. Change its lines in Manage, Sales, with the pencil, which moves the hold too.' };
  const paid = await env.DB.prepare(
    `SELECT COALESCE(SUM(amount_usd), 0) AS paid FROM invoice_payments WHERE invoice_id = ? AND account_id = ? AND status = 'confirmed'`,
  ).bind(invoice.id, accountId).first<Row>();
  if (Number(paid?.paid) > 0) return { error: 'invoice_paid', note: 'Money has been received on this invoice; its lines stay as they are.' };
  const discount = await env.DB.prepare(
    `SELECT 1 FROM invoice_line_items WHERE invoice_id = ? AND product_id IS NULL AND custom_name LIKE 'Discount %' AND price_at_sale < 0 LIMIT 1`,
  ).bind(invoice.id).first<Row>();
  if (discount) return { error: 'invoice_has_discount', note: 'Take the discount off with set_invoice_discount (percent 0), change the line, then put the discount back.' };
  return null;
}

async function lineOf(env: ToolEnv, accountId: string, invoiceId: string, args: any): Promise<{ line: Row | null; lines: Row[] }> {
  const rows = await linesOf(env, accountId, invoiceId);
  const lineId = str(args?.line_id, 100);
  const productId = str(args?.product_id, 100);
  const line = rows.find(l => lineId ? l.id === lineId : productId ? l.product_id === productId : false) ?? null;
  return { line, lines: rows };
}

/** Grams (or pieces) of this tea this invoice has already taken out of stock. */
async function takenOut(env: ToolEnv, invoice: Row, productId: string | null): Promise<number> {
  if (!productId) return 0;
  const row = await env.DB.prepare(
    'SELECT COALESCE(SUM(delta), 0) AS moved FROM stock_ledger WHERE source_invoice_id = ? AND product_id = ?',
  ).bind(invoice.id, productId).first<Row>();
  const taken = -Number(row?.moved ?? 0);
  return taken > 0 ? taken : 0;
}

/** A line's stock follows only when this invoice took it off the shelf: a tea sold from outside counted stock never moved. */
function stockFollows(line: Row, taken: number): boolean {
  return Boolean(line.product_id) && taken > 0;
}

const changeInvoiceLine: ToolHandler = async (env, auth, args) => {
  const found = await invoiceForEdit(env, auth.accountId, args);
  if ('error' in found) return found;
  const { invoice } = found;
  const refused = await refusal(env, auth.accountId, invoice);
  if (refused) return refused;

  const { line, lines } = await lineOf(env, auth.accountId, String(invoice.id), args);
  if (!line) {
    return { error: 'line_not_found', lines: lines.map(l => ({ line_id: l.id, product_id: l.product_id, name: l.name, quantity: Number(l.quantity), price_per_unit_usd: Number(l.price_at_sale) })) };
  }
  const before = { quantity: Number(line.quantity), price_at_sale: Number(line.price_at_sale) };
  const plan = plannedLine(before, args ?? {});
  if ('error' in plan) return plan;

  const unit = line.quantity_unit === 'unit' ? 'unit' : 'g';
  const taken = await takenOut(env, invoice, line.product_id ?? null);
  const follows = stockFollows(line, taken);
  const difference = plan.quantity - before.quantity;
  const totalBefore = cents(lines.reduce((sum, l) => sum + Number(l.quantity) * Number(l.price_at_sale), 0));
  const totalAfter = cents(totalBefore - before.quantity * before.price_at_sale + plan.quantity * plan.price);

  const confirm = str(args?.confirm, 100);
  if (!confirm) {
    const ticket: ChangeTicket = {
      kind: 'invoice:change_line', accountId: auth.accountId, userId: auth.userId,
      invoiceId: String(invoice.id), lineId: String(line.id), quantity: plan.quantity, price: plan.price, agent: agentName(args),
    };
    const token = await issueTicket(env, ticket, auth.tokenId);
    return previewEnvelope({
      action: 'change_invoice_line',
      invoice: { id: invoice.id, invoice_number: invoice.invoice_number, status: invoice.status },
      line: line.name,
      before: { quantity: before.quantity, unit, price_per_unit_usd: before.price_at_sale, line_total_usd: cents(before.quantity * before.price_at_sale) },
      after: { quantity: plan.quantity, unit, price_per_unit_usd: plan.price, line_total_usd: cents(plan.quantity * plan.price) },
      invoice_total_usd: { before: totalBefore, after: totalAfter },
      stock: !follows || difference === 0 ? 'left alone'
        : difference > 0 ? `${difference} ${unit} more goes out as a sale on ${invoice.invoice_number}`
          : `${-difference} ${unit} comes back from ${invoice.invoice_number}`,
      note: 'Same invoice, same number, same pay link: it shows the new total when opened.',
    }, token);
  }

  const ticket = await consumeTicket<ChangeTicket, 'invoice:change_line'>(env, confirm, 'invoice:change_line', auth);
  if (!ticket || ticket.userId !== auth.userId || ticket.invoiceId !== invoice.id || ticket.lineId !== line.id
    || ticket.quantity !== plan.quantity || ticket.price !== plan.price) return INVALID_TICKET;

  // Never put back more than this invoice took out.
  if (follows && difference < 0 && -difference > taken) return { error: 'more_than_taken', note: `This invoice took only ${taken} ${unit} out of stock, so the line cannot shrink by ${-difference}. Nothing was changed.` };
  if (follows && difference !== 0 && !env.stockMovements) return { error: 'stock_path_unavailable', note: 'Nothing was changed.' };

  const writeLine = (from: { quantity: number; price: number }, to: { quantity: number; price: number }) => env.DB.prepare(
    `UPDATE invoice_line_items SET quantity = ?, price_at_sale = ?
      WHERE id = ? AND invoice_id = ? AND quantity = ? AND price_at_sale = ?
        AND EXISTS (SELECT 1 FROM invoices WHERE id = ? AND account_id = ? AND status = ?
          AND bali_method IS NULL AND COALESCE(payment_status, '') != 'paid' AND fulfillment_claim_token IS NULL)`,
  ).bind(to.quantity, to.price, line.id, invoice.id, from.quantity, from.price, invoice.id, auth.accountId, invoice.status).run();

  const old = { quantity: before.quantity, price: before.price_at_sale };
  const written = await writeLine(old, plan);
  if (!Number(written.meta?.changes ?? 0)) return { error: 'invoice_changed_since_preview', note: 'Nothing was changed. Preview again.' };

  if (follows && difference !== 0) {
    let moved: { status: number; value: unknown };
    try {
      const product = await env.DB.prepare('SELECT stock_grams, quantity_units FROM products WHERE id = ? AND account_id = ?')
        .bind(line.product_id, auth.accountId).first<Row>();
      const current = Number((unit === 'unit' ? product?.quantity_units : product?.stock_grams) ?? 0);
      moved = await env.stockMovements!.apply({ accountId: auth.accountId, userId: auth.userId, email: auth.userEmail }, String(line.product_id), {
        movement_type: difference > 0 ? 'sale' : 'return', unit, quantity: Math.abs(difference), balance: null, expected_balance: current,
        idempotency_key: `change_invoice_line:${confirm}`, destination_product_id: null,
        note: `${invoice.invoice_number} line changed from ${before.quantity} to ${plan.quantity} ${unit}, ${ticket.agent}`, batch_id: null,
        source_invoice_id: String(invoice.id), source_invoice_number: String(invoice.invoice_number), source_compass_entry_id: null,
      });
    } catch (error) {
      moved = { status: 500, value: { error: String((error as Error)?.message ?? error) } };
    }
    if (moved.status >= 400) {
      // The stock could not follow (not enough on the shelf), so the line goes back as it was.
      const restored = await writeLine(plan, old);
      if (!Number(restored.meta?.changes ?? 0)) return { error: 'stock_not_moved_line_not_restored', detail: moved.value, note: `The stock did not move and the line could not be put back. Check ${invoice.invoice_number}.` };
      return { error: 'stock_not_moved', detail: moved.value, note: 'Nothing was changed: the stock could not follow the line.' };
    }
  }

  // On the invoice's timeline with what it was before, as the editor writes it.
  await env.DB.prepare(
    'INSERT INTO activity_logs (id, action, details, user_email, entity_type, entity_id, account_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).bind(crypto.randomUUID(), 'INVOICE_EDITED',
    `Invoice ${invoice.invoice_number} edited: ${describeLineChange([line], [{ ...line, quantity: plan.quantity, price_at_sale: plan.price }], new Map(line.product_id ? [[String(line.product_id), String(line.name ?? '')]] : []))}, via change_invoice_line, ${ticket.agent}.`,
    auth.userEmail ?? null, 'invoice', String(invoice.id), auth.accountId).run();

  return {
    committed: true,
    invoice_number: invoice.invoice_number,
    line: line.name,
    now: { quantity: plan.quantity, unit, price_per_unit_usd: plan.price, line_total_usd: cents(plan.quantity * plan.price) },
    invoice_total_usd: totalAfter,
    stock: follows && difference !== 0 ? `${difference > 0 ? 'took' : 'put back'} ${Math.abs(difference)} ${unit}` : 'left alone',
  };
};

export const invoiceLineChangeTools: ToolModule = {
  area: 'invoice-lines',
  defs: [
    {
      name: 'change_invoice_line', scope: 'sales:write',
      description: 'Correct one line of an invoice in place: its amount, its price per unit, or its whole-line price ("the cake for $65"). Use this whenever the seller changes anything on an invoice; never void and write a new one, because the customer may already hold the pay link (Adrian, 2026-12-18). The invoice keeps its number and link, which shows the new total. If this invoice already took the tea out of stock, the difference goes out or comes back with it. Not for a paid or void invoice. Name the line by product_id or line_id. Two steps: read the preview, confirm only after the seller agrees.',
      inputSchema: {
        type: 'object',
        properties: {
          invoice_id: { type: 'string' },
          invoice_number: { type: 'string', description: 'Used if invoice_id is omitted.' },
          product_id: { type: 'string', description: 'The line for this tea (the first one, if there are two).' },
          line_id: { type: 'string' },
          quantity: { type: 'number', description: 'New grams for tea, pieces for teaware. Leave out to keep it.' },
          price_per_unit_usd: { type: 'number', description: 'New price per gram or per piece.' },
          line_total_usd: { type: 'number', description: 'Instead of a unit price: what the whole line costs.' },
          agent: { type: 'string' },
          confirm: { type: 'string' },
        },
        additionalProperties: false,
      },
    },
  ],
  handlers: { change_invoice_line: changeInvoiceLine },
};
