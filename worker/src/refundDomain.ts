import { ID_LIST, idList } from './idList';

/**
 * PayPal can clear a slow payment after its order was cancelled. The payment
 * ledger takes no confirmed money on a cancelled order, so the PayPal receipt
 * is the only record of it. This finds receipts the ledger does not hold.
 */
const LATE_PAYPAL = `FROM paypal_live_orders late
 WHERE late.state='completed' AND late.capture_id IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM invoice_payments held WHERE held.account_id=late.account_id
     AND held.invoice_id=late.invoice_id AND held.request_id='live_paypal_'||late.capture_id)`;

export async function invoiceRefundTotals(env:{DB:D1Database},accountId:string,invoiceId:string){
 const row=await env.DB.prepare(`SELECT COALESCE((SELECT SUM(amount_usd) FROM invoice_payments WHERE account_id=? AND invoice_id=? AND status='confirmed'),0)
  +COALESCE((SELECT SUM(late.amount_usd) ${LATE_PAYPAL} AND late.account_id=? AND late.invoice_id=?),0) AS paid,
  COALESCE((SELECT SUM(amount_usd) FROM invoice_refunds WHERE account_id=? AND invoice_id=?),0) AS refunded`).bind(accountId,invoiceId,accountId,invoiceId,accountId,invoiceId).first() as any;
 const refunded_usd=Number(row?.refunded||0);const refund_due_usd=Math.max(0,Math.round((Number(row?.paid||0)-refunded_usd)*100)/100);
 return {refunded_usd,refund_due_usd,refund_required:refund_due_usd>0.01};
}

/** For order lists: money PayPal took on these cancelled orders that the ledger does not hold. */
export async function latePayPalByInvoice(env:{DB:D1Database},invoiceIds:string[]):Promise<Map<string,number>>{
 if(!invoiceIds.length)return new Map();
 const rows=await env.DB.prepare(`SELECT late.invoice_id,SUM(late.amount_usd) AS usd ${LATE_PAYPAL} AND late.invoice_id IN ${ID_LIST} GROUP BY late.invoice_id`).bind(idList(invoiceIds)).all();
 return new Map((rows.results as any[]).map(row=>[row.invoice_id as string,Number(row.usd||0)]));
}
