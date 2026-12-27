// Open an unpaid invoice by its number and keep adding to it (Adrian,
// 2026-12-06: "There'd be an invoice number so I could just reference it to
// add more directly to the invoice"). Lists the account's invoices whose lines
// can still change: Draft or Pending, nothing paid, no stock taken.
import React, { useEffect, useState } from 'react';
import { Button } from '../../components/shared/Button';
import { Modal } from '../../components/shared/Modal';
import { TeaSaveTile } from '../../components/shop/TeaSaveTile';
import { api } from '../../lib/api';
import { fmtShopPrice } from '../../utils/formatNumber';
import { serverStampDate } from '../../lib/serverStamp';

/** A bare field with one rule under it, on the invoice sheets. */
export const FIELD = 'border-0 border-b border-tea-border bg-transparent p-0 text-tea-text outline-none focus:border-tea-gold focus:ring-0 focus:!shadow-none focus:!outline-none';

const CAPS = 'text-ui-10 uppercase tracking-[0.2em]';

export interface OpenableInvoice {
  id: string;
  invoice_number: string;
  customer_name: string;
  customer_id: string | null;
  display_currency: string | null;
  quote_before_payment?: boolean;
  shipping_cost_usd: number | null;
  notes: string | null;
  total_usd: number;
  created_at: string;
}

/** Whether an invoice's lines can still be added to. */
export function canAddToInvoice(row: Record<string, any>): boolean {
  return !row.bali && !row.deleted_at && ['Draft', 'Pending'].includes(String(row.status)) && !row.inventory_deducted
    && (!row.payment_status || row.payment_status === 'unpaid') && !(Number(row.payment?.paid_usd) > 0);
}

/** The account's invoices that can still be added to, newest first. */
export async function loadOpenableInvoices(): Promise<OpenableInvoice[]> {
  const rows = await api.invoices.list(200);
  return rows.filter(canAddToInvoice).map(row => ({
    id: String(row.id),
    invoice_number: String(row.invoice_number ?? ''),
    customer_name: String(row.customer_name ?? ''),
    customer_id: row.customer_id ?? null,
    display_currency: row.display_currency ?? null,
    quote_before_payment: row.quote_before_payment === true,
    shipping_cost_usd: row.shipping_cost_usd == null || (row.quote_before_payment && row.shipping_quote_status !== 'confirmed') ? null : Number(row.shipping_cost_usd),
    notes: row.notes ?? null,
    total_usd: Number(row.computed_total || 0) + Number(row.shipping_cost_usd || 0),
    created_at: String(row.created_at ?? ''),
  }));
}

const digitsOf = (number: string) => number.replace(/\D/g, '').replace(/^0+/, '');
const dayOf = (stamp: string) => {
  return serverStampDate(stamp)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) ?? '';
};

interface Props {
  isOpen: boolean;
  onClose: () => void;
  prefix: string | null;
  /** The invoice open now, if one was opened, so the sheet can offer a new one instead. */
  openNumber: string | null;
  onOpen: (invoice: OpenableInvoice) => void;
  onStartNew: () => void;
}

export const OpenInvoiceSheet: React.FC<Props> = ({ isOpen, onClose, prefix, openNumber, onOpen, onStartNew }) => {
  const [text, setText] = useState('');
  const [invoices, setInvoices] = useState<OpenableInvoice[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setFailed(false);
    loadOpenableInvoices().then(rows => { if (!cancelled) setInvoices(rows); }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [isOpen]);
  const digits = digitsOf(text);
  const shown = (invoices ?? []).filter(invoice => !digits || digitsOf(invoice.invoice_number).startsWith(digits)
    || invoice.customer_name.toLowerCase().includes(text.trim().toLowerCase()));
  const open = (invoice: OpenableInvoice) => { setText(''); onOpen(invoice); onClose(); };
  return (
    <Modal isOpen={isOpen} onClose={onClose} variant="sheet" title="Add to an invoice" initialFocus="container">
      <div className="px-4 pb-6" data-testid="open-invoice">
        <div className="flex items-center gap-2 py-3">
          {prefix && <span className="num text-ui-18 text-tea-text-dim">{prefix}-</span>}
          <input value={text} onChange={e => setText(e.target.value)} placeholder="Number or name" aria-label="Invoice number or name"
            onKeyDown={e => { if (e.key === 'Enter' && shown[0]) open(shown[0]); }}
            className={`min-h-tap min-w-0 flex-1 num text-ui-18 tabular-nums placeholder:text-tea-text-dim ${FIELD}`} />
        </div>
        <p className={`${CAPS} pb-1 pt-2 text-tea-text-sec`}>Unpaid</p>
        {failed && <p role="alert" className="py-3 font-body text-ui-13 italic text-tea-text-sec">The invoices could not load.</p>}
        {!failed && invoices === null && <p role="status" className="py-3 font-body text-ui-13 italic text-tea-text-sec">Loading</p>}
        {invoices !== null && shown.length === 0 && <p className="py-3 font-body text-ui-13 italic text-tea-text-sec">No unpaid invoice matches</p>}
        {shown.map(invoice => (
          <button key={invoice.id} type="button" onClick={() => open(invoice)} data-testid="open-invoice-row"
            className="-mx-4 flex w-[calc(100%+2rem)] items-center gap-2.5 border-b border-tea-border px-4 py-3 text-left hover:bg-tea-text/5">
            <TeaSaveTile name={invoice.invoice_number} saved={false} background="var(--tea-accent-sub)" savedColor="var(--tea-gold)" mark={dayOf(invoice.created_at)} caption="Unpaid" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-ui-18 font-medium leading-tight text-tea-text">{invoice.customer_name || 'No name'}</span>
            <span className="block truncate font-body text-ui-13 italic text-tea-text-sec">{invoice.invoice_number}{invoice.quote_before_payment && invoice.shipping_cost_usd === null && ' · Before shipping'}</span>
            </span>
            <span className="flex h-9 shrink-0 items-center rounded-md border border-tea-border px-2.5 num text-ui-12 font-medium tabular-nums text-tea-text">{fmtShopPrice(invoice.total_usd)}</span>
          </button>
        ))}
        {openNumber && <Button variant="quiet" size="sm" className="mt-2" onClick={() => { onStartNew(); onClose(); }}>Start a new invoice</Button>}
      </div>
    </Modal>
  );
};
