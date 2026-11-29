// Fake shop for the invoices and Sent UX preview. No real person, invoice or
// tea: every name here is made up.
import type { Product, SendSummary } from '../../../admin/types';
import type { EligibleSalesProduct } from '../../../lib/api';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString().replace('T', ' ').slice(0, 19);

export const PREVIEW_SELLER = { slug: 'mei-preview', name: 'Mei Lin', shop: 'Mei’s Tea Room' };
export const PREVIEW_TOKEN = '0123456789abcdef0123456789abcdef';

export function previewSends(): SendSummary[] {
  return [
    {
      kind: 'invoice', id: 'inv-1', title: 'TJB-00041', to: 'Sam Ortega', sent_at: hoursAgo(5), live: true, teas: 2,
      total_usd: 64, payment_status: 'unpaid', opened_times: 2, first_opened_at: hoursAgo(4), last_opened_at: hoursAgo(1),
      teas_opened: 1, counted_before: 0, orders: 0, link: null, collection_id: null, status: 'Pending', payment_reported: true,
    },
    {
      kind: 'invoice', id: 'inv-2', title: 'TJB-00040', to: 'Priya Nair', sent_at: hoursAgo(30), live: true, teas: 3,
      total_usd: 118.5, payment_status: 'unpaid', opened_times: 0, first_opened_at: null, last_opened_at: null,
      teas_opened: 0, counted_before: 0, orders: 0, link: null, collection_id: null, status: 'Pending', payment_reported: false,
    },
    {
      kind: 'collection', id: 'col-1', title: 'Spring greens', to: 'Jonas Berg', sent_at: hoursAgo(50), live: true, teas: 5,
      total_usd: null, payment_status: null, opened_times: 3, first_opened_at: hoursAgo(48), last_opened_at: hoursAgo(20),
      teas_opened: 4, counted_before: 0, orders: 1, link: 'https://teajia.com/c/spring-greens', collection_id: 'c1', status: null, payment_reported: false,
    },
    {
      kind: 'invoice', id: 'inv-3', title: 'TJB-00039', to: 'Lena Park', sent_at: hoursAgo(80), live: true, teas: 1,
      total_usd: 42, payment_status: 'unpaid', opened_times: 1, first_opened_at: hoursAgo(70), last_opened_at: hoursAgo(70),
      teas_opened: 1, counted_before: 0, orders: 0, link: null, collection_id: null, status: 'Pending', payment_reported: false,
    },
    {
      kind: 'invoice', id: 'inv-4', title: 'TJB-00038', to: 'Tom Reyes', sent_at: hoursAgo(120), live: true, teas: 2,
      total_usd: 77, payment_status: 'paid', opened_times: 4, first_opened_at: hoursAgo(119), last_opened_at: hoursAgo(100),
      teas_opened: 2, counted_before: 0, orders: 0, link: null, collection_id: null, status: 'Filled', payment_reported: false,
    },
  ];
}

export function previewSendRecord(kind: 'invoice' | 'collection', id: string) {
  const send = previewSends().find(row => row.id === id);
  return {
    kind, id, title: send?.title ?? id, to: send?.to ?? null, sent_at: send?.sent_at ?? null, link: send?.link ?? null, live: true,
    teas: [
      { product_id: 'p1', name: 'Red Robe 2024', amount: '50g', price_usd: 40, times_opened: 2, saved_by: [], tasted_by: [], ordered: false },
      { product_id: null, name: 'Small clay teapot', amount: '×1', price_usd: 24, times_opened: 0, saved_by: [], tasted_by: [], ordered: false },
    ],
    opens: { times: send?.opened_times ?? 0, visitors: 1, first_at: send?.first_opened_at ?? null, last_at: send?.last_opened_at ?? null, signed_in: [], by_you: 0, counted_before: null },
    kept_by: [],
    money: kind === 'invoice' ? {
      subtotal_usd: send?.total_usd ?? 0, discount_percent: null, discount_usd: 0, shipping_usd: 0, total_usd: send?.total_usd ?? 0,
      paid_usd: send?.payment_status === 'paid' ? send.total_usd ?? 0 : 0, claimed_usd: send?.payment_reported ? send.total_usd ?? 0 : 0,
      payment_status: send?.payment_status ?? null, payments: [],
    } : null,
    orders: [],
    status: send?.status ?? null,
  };
}

export const PREVIEW_CUSTOMERS = [
  { id: 'cust-1', name: 'Sam Ortega', whatsapp: '+15550101', type: 'customer' },
  { id: 'cust-2', name: 'Priya Nair', whatsapp: '+15550102', type: 'customer' },
];

export function previewPayAccess() {
  return {
    access: 'open', via: 'link',
    contributor: { id: 'contrib-1', display_name: PREVIEW_SELLER.name, business_name: PREVIEW_SELLER.shop, portrait_url: null },
    viewer: { signed_in: false, is_owner: false, request_status: null },
    invoice: {
      invoice_number: 'TJB-00041', customer_name: 'Sam Ortega', date: hoursAgo(5), outstanding_usd: 64, kept: false, yours_to_send: false,
      lines: [
        { product_id: 'p1', name: 'Red Robe 2024', type: 'Oolong', chinese_name: '大红袍', year: 2024, origin_region: 'Wuyi', origin_country: 'China', form: 'Loose', image_url: null, quantity: 50, unit: 'g', line_total_usd: 40, description: 'Roasted rock oolong, warm and mineral.' },
        { product_id: null, name: 'Small clay teapot', type: null, chinese_name: null, year: null, origin_region: null, origin_country: null, form: null, image_url: null, quantity: 1, unit: 'piece', line_total_usd: 24 },
      ],
      collection: null, discount: null, discount_editable: false,
    },
  };
}

export function previewPaymentMethods() {
  return {
    contributor: { slug: PREVIEW_SELLER.slug, display_name: PREVIEW_SELLER.name, portrait_url: null, associations: [] },
    account: null, resolution: 'default', hasAnyMethod: true,
    methods: [
      { id: 'pm-1', account_id: null, method_type: 'bank_transfer', label: 'Wise', recipient_name: 'Mei Lin', account_identifier: '@meilin-tea', instructions: 'Send to the Wise tag, any currency.', external_url: null, qr_image_url: null, position: 0, is_published: true },
    ],
    context: { local: null },
  };
}

// A small fake shelf, so adding a tea by code or name can be tried. Codes
// follow the shop's form: vendor V1's second tea is V1T2.
type PreviewTea = { id: string; code: string | null; name: string; type: string; grams: number; price: number; year?: number; form?: string; piece?: number };
const PREVIEW_VENDORS: Record<string, string> = { V1: 'Wuyi Rock Garden', V3: 'Bulang Hill Co-op', V7: 'Fuding Spring' };
const PREVIEW_TEAS: PreviewTea[] = [
  { id: 'p-v1t1', code: 'V1T1', name: 'Red Robe', type: 'Oolong', grams: 420, price: 0.8, year: 2024 },
  { id: 'p-v1t2', code: 'V1T2', name: 'Iron Arhat', type: 'Oolong', grams: 180, price: 0.95 },
  { id: 'p-v1t3', code: 'V1T3', name: 'Water Sprite', type: 'Oolong', grams: 0, price: 0.7 },
  { id: 'p-v3t1', code: 'V3T1', name: 'Bulang Old Tree', type: 'Sheng', grams: 2280, price: 0.3, year: 2016, form: 'Cake', piece: 357 },
  { id: 'p-v3t4', code: 'V3T4', name: 'Menghai Shou Brick', type: 'Shou', grams: 750, price: 0.4, year: 2012, form: 'Brick', piece: 250 },
  { id: 'p-v7t2', code: 'V7T2', name: 'Silver Needle', type: 'White', grams: 90, price: 1.2 },
  { id: 'p-v7t5', code: 'V7T5', name: 'Dragon Well Spring', type: 'Green', grams: 300, price: 0.9 },
  { id: 'p-old', code: null, name: 'Dian Hong Gold Buds', type: 'Black', grams: 250, price: 0.5 },
  { id: 'p-pot', code: null, name: 'Small clay teapot', type: 'Teaware', grams: 3, price: 24 },
];

export function previewProducts(): Product[] {
  return PREVIEW_TEAS.map(t => ({
    id: t.id, type: t.type, givenName: t.name, year: t.year, form: t.form, pieceWeightG: t.piece, productName: t.name, originCountry: 'China', originRegion: '',
    pricePerGramUSD: t.type === 'Teaware' ? null : t.price, fixedRetailPriceUSD: t.type === 'Teaware' ? t.price : undefined,
    costPerGramUSD: null, costAmount: null, stockGrams: t.type === 'Teaware' ? 0 : t.grams, quantityUnits: t.type === 'Teaware' ? t.grams : undefined,
    lowStockThreshold: 0, description: '', tastingNotes: [], imageUrl: '', status: 'Active' as const, costCurrency: 'USD',
    quantityPurchased: 0, isPersonal: false, canReorder: true, isPublic: true, shownInShop: true,
  }) as Product);
}

export function previewEligibleProducts(): EligibleSalesProduct[] {
  return PREVIEW_TEAS.map(t => ({
    product_id: t.id, product_name: t.name, owner_id: null, owner_name: null,
    quantity_unit: t.type === 'Teaware' ? 'unit' : 'g', physical_quantity: t.grams, held_quantity: 0, available_quantity: t.grams,
    price_floor: null, grant_id: null, permission_reason: 'account_owner', short_code: t.code,
    vendor_name: t.code ? PREVIEW_VENDORS[t.code.split('T')[0]] : null,
  }) as EligibleSalesProduct);
}
