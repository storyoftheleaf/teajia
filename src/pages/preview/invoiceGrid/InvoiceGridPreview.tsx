// The real invoice sheet (QuickInvoiceModal) on made-up teas, for looking at
// it on a phone while developing: /preview/invoice-grid. Nothing is saved or
// sent: the shop's API is answered here, and anything else is refused in the
// page (uxCurateStock/installStub.ts). Reachable while developing only (App.tsx).
import { useState } from 'react';
import { installPreviewStub } from '../uxCurateStock/installStub';
import { Button } from '../../../components/shared/Button';
import { QuickInvoiceModal } from '../../../admin/components/QuickInvoiceModal';
import { api, setToken } from '../../../lib/api';
import { useAppStore } from '../../../lib/store';
import { ELIGIBLE, NEW_INVOICE_NUMBER, OPEN_INVOICES, PRODUCTS, teaByCode } from './fixtures';

installPreviewStub();

const ACCOUNT = 'preview-account';
const CUSTOMERS = [
  { id: 'c-1', name: 'Mei Lin', whatsapp: '+886 912 345 678', preferredCurrency: 'USD' },
  { id: 'c-2', name: 'Daniel Ko', whatsapp: '+1 415 555 0134', preferredCurrency: 'USD' },
  { id: 'c-3', name: 'Sari Wijaya', whatsapp: '+62 812 5550 144', preferredCurrency: 'USD' },
];
const linesOf = (number: string) => (OPEN_INVOICES.find(invoice => invoice.number === number)?.lines ?? []).map((line, i) => {
  const tea = teaByCode(line.code);
  return { id: `${number}-${i}`, product_id: tea?.productId ?? null, product_name: tea?.name ?? line.code, quantity: line.grams, quantity_unit: tea?.unit === 'pcs' ? 'unit' : 'g', price_at_sale: tea?.price ?? 0 };
});

let stubbed = false;
function stubShop() {
  if (stubbed || !import.meta.env.DEV) return;
  stubbed = true;
  const payload = btoa(JSON.stringify({ sub: 'preview', active_account_id: ACCOUNT, exp: Math.floor(Date.now() / 1000) + 3600 }));
  setToken(`preview.${payload}.signature`);
  useAppStore.setState({ activeAccountId: ACCOUNT });
  Object.assign(api.customers, { list: async () => CUSTOMERS });
  Object.assign(api.rates, { list: async () => [] });
  Object.assign(api.sales, { eligibleProducts: async () => ELIGIBLE });
  Object.assign(api.invoices, {
    nextNumber: async () => ({ number: NEW_INVOICE_NUMBER }),
    list: async () => OPEN_INVOICES.map((invoice, i) => ({
      id: invoice.number, invoice_number: invoice.number, customer_name: invoice.customer,
      customer_id: CUSTOMERS.find(customer => customer.name === invoice.customer)?.id ?? null,
      status: 'Pending', payment_status: 'unpaid', inventory_deducted: 0, display_currency: 'USD', shipping_cost_usd: 0, notes: null,
      computed_total: linesOf(invoice.number).reduce((sum, line) => sum + line.quantity * line.price_at_sale, 0),
      created_at: `2026-12-0${4 - i} 09:00:00`,
    })),
    getItems: async (id: string) => linesOf(id),
    findCreateRequest: async () => { throw new Error('none'); },
  });
}

export default function InvoiceGridPreview() {
  stubShop();
  const [open, setOpen] = useState(true);
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-3 bg-tea-bg text-tea-text" data-testid="invoice-grid-preview">
      <p className="font-display text-ui-24">Mei Lin</p>
      <Button onClick={() => setOpen(true)}>New invoice</Button>
      <QuickInvoiceModal isOpen={open} onClose={() => setOpen(false)} onSuccess={() => {}} products={PRODUCTS}
        prefill={{ customerName: 'Mei Lin' }} showToast={() => {}} />
    </div>
  );
}
