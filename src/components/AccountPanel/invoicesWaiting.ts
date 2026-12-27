import type { InvoicePayment } from '../../lib/api';
import { formatRupiah, type BaliOrder } from '../../lib/baliOrder';
import { baliReceipt } from '../../lib/baliReceipt';
import { parseLedgerTime, relativeTime } from '../../lib/incidentWords';

/**
 * The invoices a seller is waiting on, for Your Table (Adrian, 2026-11-28:
 * "When I receive the payment, where do I mark it as received? Inside of your
 * table should be all of this... the invoice, editor and everything else").
 *
 * One read of the invoice list the panel already makes, joined to what
 * happened to each sent link. The section that draws it is
 * `InvoicesSection.tsx`; an invoice opens in place there, and Sales still
 * holds the whole order.
 */
export interface WaitingInvoice {
  id: string;
  invoice_number: string;
  customer_name: string;
  customer_whatsapp: string | null;
  /** The email they left with a website order, when they chose email. */
  buyer_email?: string | null;
  outstanding_usd: number;
  bali?: BaliOrder;
  /** The buyer pressed "I've sent payment" and it is waiting for a yes. */
  claimed: boolean;
  part_paid: boolean;
  /** Not confirmed with the buyer yet: nothing is owed on it so far. */
  draft: boolean;
  created_at: string;
  /** The worker's payment block, whole, for the parts that open in place. */
  payment: InvoicePayment;
}

/** An invoice whose money has all arrived, lately. */
export interface ReceivedInvoice {
  id: string;
  invoice_number: string;
  customer_name: string;
  paid_usd: number;
  bali?: BaliOrder;
  paid_at: string;
}

/** What the sent link did, from the send records (`sendsApi.list`). */
export interface InvoiceOpens {
  id: string;
  opened_times: number;
  last_opened_at: string | null;
}

type InvoiceRow = {
  id: string;
  invoice_number?: string | null;
  customer_name?: string | null;
  customer_whatsapp?: string | null;
  buyer_email?: string | null;
  status?: string | null;
  created_at?: string | null;
  payment_date?: string | null;
  deleted_at?: string | null;
  payment?: InvoicePayment | null;
  bali?: BaliOrder;
};

const alive = (row: InvoiceRow) => row.status !== 'Void' && !row.deleted_at && !!row.payment;
const local = (row: InvoiceRow) => row.bali ?? row.payment?.bali;

/** Use the saved quote, even if a dollar value is also present in the books. */
export function localInvoice(bali: BaliOrder, payment?: InvoicePayment) {
  return baliReceipt({ bali, status: 'Pending', payment }).bali;
}

export function localStanding(bali: BaliOrder, claimed: boolean): string {
  const name = bali.method === 'gosend' ? 'GoSend' : 'Pickup';
  if (claimed) return `${name} · check transfer`;
  if (bali.state === 'requested') return bali.method === 'gosend' ? 'GoSend · check fare' : 'Pickup · awaiting acceptance';
  if (bali.state === 'unavailable') return 'GoSend unavailable';
  if (bali.state === 'expired') return `${name} · hold expired`;
  if (bali.state === 'paid') return `${name} · paid`;
  return name;
}

/** One invoice row as the parts that open it in place read it (Your Table, Today). */
export function waitingInvoiceOf(row: InvoiceRow & { payment: InvoicePayment }): WaitingInvoice {
  return {
    id: row.id,
    invoice_number: row.invoice_number || '',
    customer_name: (row.customer_name || '').trim(),
    customer_whatsapp: row.customer_whatsapp?.trim() || null,
    buyer_email: row.buyer_email || null,
    outstanding_usd: row.payment.outstanding_usd,
    bali: local(row),
    claimed: row.payment.claims_pending > 0,
    part_paid: row.payment.paid_usd > 0,
    draft: row.status === 'Draft',
    created_at: row.created_at || '',
    payment: row.payment,
  };
}

export function invoicesWaiting(invoices: InvoiceRow[]): WaitingInvoice[] {
  return invoices
    .filter(row => {
      const bali = local(row);
      return alive(row) && (bali ? bali.state !== 'paid' && bali.state !== 'cancelled' : row.payment!.outstanding_usd > 0);
    })
    .map(row => waitingInvoiceOf(row as InvoiceRow & { payment: InvoicePayment }))
    // A buyer who says they paid comes first, then the oldest.
    .sort((a, b) => Number(b.claimed) - Number(a.claimed) || a.created_at.localeCompare(b.created_at));
}

/** How long a received payment stays on the table before it goes quiet. */
export const RECEIVED_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Paid in full within the last week, newest first, three at most. */
export function invoicesReceived(invoices: InvoiceRow[], now: number = Date.now()): ReceivedInvoice[] {
  return invoices
    .filter(row => {
      const bali = local(row);
      return alive(row) && (bali ? bali.state === 'paid' && bali.paid_idr > 0 && bali.paid_idr === localInvoice(bali).total_idr
        : row.payment!.outstanding_usd <= 0 && row.payment!.paid_usd > 0);
    })
    .map(row => ({
      id: row.id,
      invoice_number: row.invoice_number || '',
      customer_name: (row.customer_name || '').trim(),
      paid_usd: row.payment!.paid_usd,
      bali: local(row),
      paid_at: row.payment_date || '',
    }))
    .filter(row => {
      const at = parseLedgerTime(row.paid_at);
      return at !== null && now - at <= RECEIVED_DAYS * DAY_MS && at - now <= DAY_MS;
    })
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at))
    .slice(0, 3);
}

/** Everything the section shows, worked out once from the one invoice read. */
export interface InvoicesTable {
  waiting: WaitingInvoice[];
  received: ReceivedInvoice[];
}

export function invoicesTable(invoices: InvoiceRow[], now: number = Date.now()): InvoicesTable {
  return { waiting: invoicesWaiting(invoices), received: invoicesReceived(invoices, now) };
}

/** What is owed across the confirmed invoices, and to how many of them. A draft is not owed yet. */
export function owedTotal(waiting: WaitingInvoice[]) {
  let usd = 0, idr = 0, invoices = 0, claimed = 0;
  for (const invoice of waiting) {
    if (invoice.draft) continue;
    if (invoice.bali) {
      const bali = localInvoice(invoice.bali, invoice.payment);
      if (bali.state !== 'quoted' || bali.total_idr == null) continue;
      idr += bali.total_idr - bali.paid_idr;
    } else usd += invoice.outstanding_usd;
    invoices++;
    if (invoice.claimed) claimed++;
  }
  return { usd: Math.round(usd * 100) / 100, ...(idr > 0 ? { idr } : {}), invoices, claimed };
}

export function owedAmount(owed: ReturnType<typeof owedTotal>, dollars: (amount: number) => string): string {
  return [owed.usd > 0 ? dollars(owed.usd) : null, owed.idr !== undefined ? formatRupiah(owed.idr) : null].filter(Boolean).join(' · ');
}

/** What sets a waiting invoice apart, when anything does: a draft, or money already in. */
export function standingNote(invoice: Pick<WaitingInvoice, 'draft' | 'part_paid'> & Partial<WaitingInvoice>): string {
  if (invoice.bali) return localStanding(localInvoice(invoice.bali, invoice.payment), !!invoice.claimed);
  if (invoice.draft) return 'draft';
  return invoice.part_paid ? 'part paid' : '';
}

/** Whether the person has looked at what was sent. Empty while the send records are unread. */
export function openedNote(opens: InvoiceOpens | undefined, now: number = Date.now()): string {
  if (!opens) return '';
  if (opens.opened_times < 1) return 'not opened yet';
  return opens.last_opened_at ? `opened ${relativeTime(opens.last_opened_at, now)}` : 'opened';
}

/** How long ago the invoice was made: "today", or relativeTime's words. */
export function sentNote(createdAt: string, now: number = Date.now()): string {
  const at = parseLedgerTime(createdAt);
  if (at === null) return '';
  return now - at < DAY_MS ? 'today' : relativeTime(createdAt, now);
}

/** The whole order in Sales, with that invoice open. */
export const waitingInvoicePath = (id: string) => `/admin/activity?invoice=${encodeURIComponent(id)}`;
/** The invoice editor, which Sales opens as a step. */
export const editInvoicePath = (id: string) => `/admin/activity?edit=${encodeURIComponent(id)}`;
