// Add the tea open in Stock's rail to an order, right there (Adrian, 2026-12-18:
// "if I'm actually on that T, I should click add and it should let me do it.
// Not open the invoice manager"). Pick an amount, then an unpaid invoice or a
// new one; the line is priced exactly as the invoice sheet prices it.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../../../components/shared/Button';
import { api } from '../../../../lib/api';
import { fmtShopPrice } from '../../../../utils/formatNumber';
import { sentInvoicePath } from '../../../../lib/sentPaths';
import { buildEligibleQuickInvoiceSuggestions, type EligibleQuickInvoiceSuggestion } from '../../QuickInvoiceModal';
import { invoiceAmountOptions, invoiceAmountTotal, amountWords } from '../../invoiceLineAmounts';
import { loadOpenableInvoices, type OpenableInvoice } from '../../OpenInvoiceSheet';
import type { Product } from '../../../types';

/** One invoice line for `grams` of this tea, priced on the shop's curve as the invoice sheet does. */
export function railOrderLine(tea: EligibleQuickInvoiceSuggestion, amount: number) {
  const rate = tea.price ?? 0;
  return {
    product_id: tea.productId, custom_name: null, quantity: amount,
    quantity_unit: tea.unit === 'pcs' ? 'unit' as const : 'g' as const,
    price_at_sale: amount > 0 ? invoiceAmountTotal(tea, rate, amount) / amount : rate,
  };
}

/** An invoice's lines as they are, ready to go back in one replace with the new one. */
const keptLine = (row: Record<string, any>) => ({
  product_id: row.product_id ?? null, custom_name: row.product_id ? null : (row.custom_name || 'Item'),
  quantity: Number(row.quantity), quantity_unit: row.quantity_unit === 'unit' ? 'unit' as const : 'g' as const,
  price_at_sale: Number(row.price_at_sale),
});

export function RailAddToOrder({ tea, onDone }: { tea: Product; onDone?: () => void }) {
  const eligible = useQuery({ queryKey: ['sales-eligible-products'], queryFn: () => api.sales.eligibleProducts(), staleTime: 30_000 });
  const open = useQuery({ queryKey: ['openable-invoices'], queryFn: loadOpenableInvoices, staleTime: 15_000 });
  const line = eligible.data ? buildEligibleQuickInvoiceSuggestions([tea], eligible.data)[0] ?? null : null;
  const [amount, setAmount] = useState<number | null>(null);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; number: string } | null>(null);
  const [error, setError] = useState('');

  if (eligible.isLoading) return <p className="stock-tea-rail-note">Loading…</p>;
  if (!line || line.price == null) return <p className="stock-tea-rail-note">{tea.type === 'Teaware' ? 'This piece' : 'This tea'} can go on an order once it is in the Shop place with a price and stock.</p>;
  const options = invoiceAmountOptions(line, line.price);
  const chosen = amount ?? options.find(option => option.grams === 50)?.grams ?? options[0]?.grams ?? null;

  const add = async (invoice: OpenableInvoice | null) => {
    if (!chosen || busy) return;
    setBusy(true); setError('');
    try {
      const added = railOrderLine(line, chosen);
      if (invoice) {
        const rows = await api.invoices.getItems(invoice.id) as Record<string, any>[];
        await api.invoices.updateItems(invoice.id, { lineItems: [...rows.map(keptLine), added] });
        setDone({ id: invoice.id, number: invoice.invoice_number });
      } else {
        const created = await api.invoices.create({ customer_name: newName.trim() || 'Unknown', status: 'Draft', display_currency: 'USD', shipping_cost_usd: 0 }, [added], crypto.randomUUID());
        setDone({ id: String(created.id), number: String(created.invoice_number ?? '') });
      }
      void open.refetch(); onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'It could not be added.');
    } finally { setBusy(false); }
  };

  if (done) return <div className="stock-rail-order" role="status">
    <p className="text-ui-13 text-tea-text">Added {amountWords(chosen ?? 0, line.unit)} to {done.number || 'the new invoice'}.</p>
    <span className="flex flex-wrap gap-3">
      <Link className="tap-target text-ui-12 text-tea-gold hover:text-tea-gold-lt" to={sentInvoicePath(done.id)}>Open the invoice</Link>
      <Button variant="plain" type="button" className="tap-target text-ui-12 text-tea-text-sec hover:text-tea-text" onClick={() => setDone(null)}>Add more</Button>
    </span>
  </div>;

  return <div className="stock-rail-order" data-testid="rail-add-to-order">
    <div className="stock-rail-order-amounts" role="group" aria-label="Amount">
      {options.map(option => <button key={option.grams} type="button" aria-pressed={option.grams === chosen} onClick={() => setAmount(option.grams)}>
        <span>{option.label ?? amountWords(option.grams, line.unit)}</span><span className="num">{fmtShopPrice(option.totalUsd)}</span>
      </button>)}
    </div>
    <p className="stock-switch-label">Add to</p>
    <div className="stock-rail-order-invoices">
      {(open.data ?? []).slice(0, 5).map(invoice => <button key={invoice.id} type="button" disabled={busy} onClick={() => void add(invoice)}>
        <span className="num">{invoice.invoice_number}</span><span className="truncate">{invoice.customer_name}</span>
      </button>)}
      <form className="stock-rail-order-new" onSubmit={event => { event.preventDefault(); void add(null); }}>
        <input value={newName} onChange={event => setNewName(event.target.value)} placeholder="New invoice for…" aria-label="Name on a new invoice" />
        <Button variant="secondary" size="sm" type="submit" disabled={busy}>New</Button>
      </form>
    </div>
    {error ? <p role="alert" className="text-ui-12 text-tea-text-sec">{error}</p> : null}
  </div>;
}
