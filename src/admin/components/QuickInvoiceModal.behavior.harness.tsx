import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../../context/ThemeContext';
import { api, ApiError, setToken } from '../../lib/api';
import type { EligibleSalesProduct } from '../../lib/api';
import { useAppStore } from '../../lib/store';
import type { Product } from '../types';
import { QuickInvoiceModal } from './QuickInvoiceModal';
import '../../styles/tailwind.css';
import '../../styles/card-utilities.css';

type PendingRequest = {
  activeAccountId: string | null;
  headerAccountId: string | null;
  resolve: (rows: EligibleSalesProduct[]) => void;
  reject: (error: Error) => void;
};

const requests: PendingRequest[] = [];
const invoiceCalls: Array<{ invoice: unknown; items: unknown; key: string }> = [];
const committedInvoices = new Map<string, { id: string; invoice_number: string }>();
let loseInvoiceResponse = false;
const toasts: Array<{ message: string; type?: string }> = [];
const updateCalls: Array<{ id: string; data: unknown }> = [];

const product = (id: string, name: string, type: Product['type'] = 'Oolong', status: Product['status'] = 'Active'): Product => ({
  id, givenName: name, productName: name, type, status, form: type === 'Teaware' ? 'Other' : 'Loose',
  originCountry: '', originRegion: '', pricePerGramUSD: type === 'Teaware' ? 20 : 0.4,
  fixedRetailPriceUSD:type === 'Teaware'?25:null, quantityUnits:type === 'Teaware'?3:undefined,
  costPerGramUSD: 0, costAmount: 0, stockGrams: type === 'Teaware'?0:100, lowStockThreshold: 0,
  description: '', tastingNotes: [], imageUrl: '', costCurrency: 'USD', quantityPurchased: 0,
  isPersonal: false, canReorder: false, isPublic: false, shownInShop: false,
});

const products = [
  product('tea-a', 'Account A Tea'),
  product('tea-b', 'Account B Tea'),
  product('tray', 'Tea Tray', 'Teaware'),
  product('misc', 'Misc Item', 'Misc'),
  product('missing', 'Missing Type', 'MISSING_TYPE'),
  product('draft', 'Draft Tea', 'Oolong', 'Draft'),
  product('archived', 'Archived Tea', 'Oolong', 'Archived'),
];

const originalFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  if (url.includes('/api/invoices/next-number')) return new Response(JSON.stringify({ number: 'INV-00009' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (!url.includes('/api/sales/eligible-products')) return originalFetch(input, init);
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
  return new Promise<Response>((resolve, reject) => {
    requests.push({
      activeAccountId: useAppStore.getState().activeAccountId,
      headerAccountId: headers.get('X-Teajia-Account'),
      resolve: rows => resolve(new Response(JSON.stringify(rows), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      })),
      reject,
    });
  });
};
Object.assign(api.customers, { list: async () => [] });
Object.assign(api.rates, { list: async () => [] });
Object.assign(api.invoices, {
  create: async (invoice: unknown, items: unknown, key: string) => {
    invoiceCalls.push({ invoice, items, key });
    if (!committedInvoices.has(key)) committedInvoices.set(key, { id: 'invoice-1', invoice_number: 'INV-1' });
    if (loseInvoiceResponse) throw new TypeError('Failed to fetch');
    return committedInvoices.get(key);
  },
  list: async () => [
    { id: 'open-7', invoice_number: 'INV-00007', customer_name: 'Mira', status: 'Draft', payment_status: 'unpaid', inventory_deducted: 0, computed_total: 30, shipping_cost_usd: 0, created_at: '2026-12-01 10:00:00', payment: null },
    { id: 'paid-6', invoice_number: 'INV-00006', customer_name: 'Paid Person', status: 'Paid', payment_status: 'paid', inventory_deducted: 1, computed_total: 40, shipping_cost_usd: 0, created_at: '2026-11-30 10:00:00', payment: null },
  ],
  getItems: async () => [{ id: 'line-1', product_id: null, custom_name: 'Gaiwan', quantity: 1, quantity_unit: 'unit', price_at_sale: 30 }],
  updateItems: async (id: string, data: unknown) => { updateCalls.push({ id, data }); return { success: true }; },
  mintPayLink: async () => ({ url: 'https://teajia.com/i/7-abc', invoice_number: 'INV-00007', customer_name: 'Mira', customer_whatsapp: null, recipient_name: null, outstanding_usd: 130, display_currency: 'USD' }),
  findCreateRequest: async (key: string) => {
    const found = committedInvoices.get(key);
    if (!found) throw new ApiError('Invoice request not found', 404);
    return found;
  },
});

const root = createRoot(document.getElementById('root')!);
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
let mountId = 0;

const tokenForAccount = (accountId: string) => {
  const payload = btoa(JSON.stringify({ sub: 'tester', active_account_id: accountId, exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `test.${payload}.signature`;
};

const testApi = {
  mount(options: { accountId?: string; prefill?: Record<string, unknown>; unpricedProductIds?: string[] } = {}) {
    requests.length = 0;
    invoiceCalls.length = 0;
    updateCalls.length = 0;
    loseInvoiceResponse = false;
    toasts.length = 0;
    setToken(tokenForAccount(options.accountId || 'account-a'));
    useAppStore.setState({ activeAccountId: options.accountId || 'account-a' });
    root.render(
      <QueryClientProvider client={queryClient}><ThemeProvider><MemoryRouter>
        <QuickInvoiceModal
          key={++mountId}
          isOpen
          onClose={() => {}}
          onSuccess={() => {}}
          products={products.map(product => options.unpricedProductIds?.includes(product.id) ? { ...product, pricePerGramUSD: null, fixedRetailPriceUSD: null } : product)}
          prefill={options.prefill as any}
          showToast={(message, type) => toasts.push({ message, type })}
        />
      </MemoryRouter></ThemeProvider></QueryClientProvider>,
    );
  },
  setAccount(accountId: string) { useAppStore.setState({ activeAccountId: accountId }); },
  setTokenAccount(accountId: string) { setToken(tokenForAccount(accountId)); },
  requestAccounts() { return requests.map(request => request.headerAccountId); },
  requestScopes() { return requests.map(request => ({ activeAccountId: request.activeAccountId, headerAccountId: request.headerAccountId })); },
  resolveRequest(index: number, rows: EligibleSalesProduct[]) { requests[index]?.resolve(rows); },
  rejectRequest(index: number, message = 'Unavailable') { requests[index]?.reject(new Error(message)); },
  invoiceCalls() { return invoiceCalls; },
  updateCalls() { return updateCalls; },
  loseInvoiceResponse() { loseInvoiceResponse = true; },
  restoreInvoiceResponse() { loseInvoiceResponse = false; },
  toasts() { return toasts; },
};

declare global { interface Window { quickInvoiceTest: typeof testApi } }
window.quickInvoiceTest = testApi;
