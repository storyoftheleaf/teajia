import { BALI_ORDER_LOCK } from '../baliCheckout';
import { str } from './curateIntake';
import type { ToolEnv } from './registry';

type InvoiceRow = {
  id: string;
  invoice_number: string;
  customer_name: string | null;
  status: string;
  payment_status: string | null;
  inventory_deducted: number;
  fulfillment_claim_token: string | null;
  sold_by_user_id: string | null;
  shipping_cost_usd: number | null;
  stock_exception: string | null;
  bali_method: string | null;
};

export const BALI_ORDER_LOCKED = { error: 'bali_order_locked', spoken: BALI_ORDER_LOCK } as const;

// Preview and confirm both read the current order. Old pickup invoices have no
// Bali snapshot and keep the same tools as other manually priced invoices.
export async function invoiceForEdit(env: ToolEnv, accountId: string, args: { invoice_id?: unknown; invoice_number?: unknown }) {
  const id = str(args?.invoice_id, 100);
  const number = str(args?.invoice_number, 100);
  if (!id && !number) return { error: 'invoice_not_found', note: 'Give invoice_id or invoice_number.' };
  const invoice = await env.DB.prepare(
    `SELECT id, invoice_number, customer_name, status, payment_status, inventory_deducted, fulfillment_claim_token,
            sold_by_user_id, shipping_cost_usd, stock_exception, bali_method
       FROM invoices WHERE account_id = ? AND deleted_at IS NULL AND ${id ? 'id = ?' : 'invoice_number = ?'}`,
  ).bind(accountId, id ?? number).first<InvoiceRow>();
  if (!invoice) return { error: 'invoice_not_found' };
  if (invoice.bali_method != null) return BALI_ORDER_LOCKED;
  return { invoice };
}
