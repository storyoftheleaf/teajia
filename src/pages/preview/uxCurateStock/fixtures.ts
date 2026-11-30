// Fake shop for the Curate and Stock UX preview (/ux-preview/curate-stock).
// Nothing here is a real tea, count, cost or supplier record. The Library
// cards and the Stock teas are the same teas, joined the way the shop joins
// them (a card's draftProductId is its Stock record).
import type { Product, ProductType } from '../../../admin/types';
import type { LogisticsOrder, LogisticsShipment, LogisticsTracking } from '../../../lib/logisticsTypes';
import type { TeaCompassEntry } from '../../../components/TeaCompass/types';
import { toCamelCase } from '../../../lib/teaCompassSync';
import type { TastingData } from '../../../types';

export const YUAN_PER_USD = 7.2;

export interface PreviewSupplier { code: string; name: string; id: string }

export const SUPPLIERS: PreviewSupplier[] = [
  { code: 'V1', name: 'Huang Wei', id: 'vendor-v1' },
  { code: 'V17', name: 'Jingpintang', id: 'vendor-v17' },
  { code: 'V37', name: 'San He', id: 'vendor-v37' },
  { code: 'V40', name: 'Lao Liu An', id: 'vendor-v40' },
];

export const supplierByName = (name: string) => SUPPLIERS.find(s => s.name.toLowerCase() === name.toLowerCase()) ?? null;

/** The shop's own stock places (placeholders). The first is where a bare count goes. */
export const PLACES = [
  { id: 'place-shop', name: 'The shop', words: ['shop', 'store'] },
  { id: 'place-house', name: "Adrian's house", words: ['house', 'home'] },
] as const;

/** One tea on the shelf: the real Product the Stock list draws, plus where it is kept. */
export interface PreviewTea {
  code: string;
  supplier: string;
  shop: number;
  house: number;
  product: Product;
}

interface TeaSeed {
  code: string; name: string; type: ProductType; year?: number; nickname?: string;
  shop: number; house: number; low: number; costYuanPerG: number; priceUsd: number;
  /** Left out: the tea still waits on its write-up. */
  written?: false;
  /** In Stock, never counted: Waiting asks how much there is. */
  uncounted?: true;
  /** In Stock with no cost: Waiting asks what it cost. */
  uncosted?: true;
}

function product(seed: TeaSeed, supplier: PreviewSupplier): Product {
  return {
    id: `tea-${seed.code.toLowerCase()}`,
    type: seed.type,
    givenName: seed.nickname ?? '',
    productName: seed.name,
    year: seed.year,
    originCountry: 'China',
    originRegion: '',
    pricePerGramUSD: seed.priceUsd,
    costPerGramUSD: Math.round((seed.costYuanPerG / YUAN_PER_USD) * 100) / 100,
    costAmount: seed.uncosted ? null : seed.costYuanPerG * 1000,
    stockGrams: seed.shop + seed.house,
    lowStockThreshold: seed.low,
    stockVerifiedAt: seed.uncounted ? undefined : '2026-11-02T09:00:00Z',
    description: seed.written === false ? '' : 'Written up.',
    tastingNotes: [],
    imageUrl: '',
    vendor: supplier.name,
    vendorId: supplier.id,
    status: 'Active',
    costCurrency: 'Yuan',
    costCurrencySource: 'stated',
    quantityPurchased: 1000,
    isPersonal: false,
    canReorder: true,
    isPublic: true,
    // Off the shop's shelf in the preview, so no tea asks for its Tea Wisdom entry (that list is real data).
    shownInShop: seed.code === 'V1T1',
    stockKnownAt: '2026-11-02T09:00:00Z',
  };
}

const SEEDS: Record<string, TeaSeed[]> = {
  V1: [
    { code: 'V1T1', name: 'Jin Jun Mei', type: 'Red', year: 2025, shop: 600, house: 220, low: 300, costYuanPerG: 1.8, priceUsd: 0.85 },
    { code: 'V1T2', name: 'Lapsang Souchong', type: 'Red', year: 2025, shop: 310, house: 0, low: 400, costYuanPerG: 0.9, priceUsd: 0.45 },
    { code: 'V1T3', name: 'Huang Wei Red', type: 'Red', year: 2024, shop: 1460, house: 0, low: 500, costYuanPerG: 0.7, priceUsd: 0.35 },
    { code: 'V1T4', name: 'Bai Mu Dan', type: 'White', year: 2019, shop: 1800, house: 400, low: 500, costYuanPerG: 0.6, priceUsd: 0.32 },
  ],
  V17: [
    { code: 'V17T1', name: 'Mi Lan Xiang Dancong', nickname: 'honey orchid', type: 'Oolong', year: 2025, shop: 500, house: 140, low: 300, costYuanPerG: 1.2, priceUsd: 0.6 },
    { code: 'V17T2', name: 'Ba Xian Dancong', type: 'Oolong', year: 2025, shop: 180, house: 0, low: 250, costYuanPerG: 1.0, priceUsd: 0.5 },
    { code: 'V17T3', name: 'Rou Gui', type: 'Oolong', year: 2024, shop: 950, house: 0, low: 300, costYuanPerG: 1.5, priceUsd: 0.7, written: false },
    { code: 'V17T4', name: 'Da Hong Pao', nickname: 'big red robe', type: 'Oolong', year: 2024, shop: 120, house: 0, low: 250, costYuanPerG: 1.6, priceUsd: 0.75 },
  ],
  V37: [
    { code: 'V37T1', name: 'Menghai Sheng', type: 'Sheng', year: 2016, shop: 1428, house: 357, low: 357, costYuanPerG: 0.8, priceUsd: 0.4 },
    { code: 'V37T2', name: 'Menghai Shou', type: 'Shou', year: 2012, shop: 1071, house: 0, low: 357, costYuanPerG: 0.5, priceUsd: 0.25 },
    { code: 'V37T3', name: 'Yiwu Spring', type: 'Sheng', year: 2021, shop: 260, house: 0, low: 357, costYuanPerG: 1.4, priceUsd: 0.65 },
  ],
  V40: [
    { code: 'V40T1', name: 'Lu An Basket', type: 'Dark', year: 2008, shop: 1200, house: 300, low: 500, costYuanPerG: 1.1, priceUsd: 0.55 },
    { code: 'V40T2', name: 'Liu Bao', type: 'Dark', year: 2010, shop: 900, house: 0, low: 300, costYuanPerG: 0.9, priceUsd: 0.42 },
    { code: 'V40T3', name: 'Liu An Gua Pian', type: 'Green', year: 2025, shop: 75, house: 0, low: 200, costYuanPerG: 1.3, priceUsd: 0.6 },
  ],
};

export function seedTeas(): PreviewTea[] {
  return SUPPLIERS.flatMap(supplier => (SEEDS[supplier.code] ?? []).map(seed => ({
    code: seed.code,
    supplier: supplier.code,
    shop: seed.shop,
    house: seed.house,
    product: product(seed, supplier),
  })));
}

/** Stock teas only the Library reads (not on the Stock screens' shelf), so
 *  Waiting's two Stock questions each have a tea: one never counted, one with no cost. */
const WAITING_SEEDS: Record<string, TeaSeed[]> = {
  V40: [{ code: 'V40T5', name: 'Tian Jian', type: 'Dark', year: 2015, shop: 0, house: 0, low: 300, costYuanPerG: 0.8, priceUsd: 0.4, uncounted: true }],
  V37: [{ code: 'V37T6', name: 'Jingmai Gushu', type: 'Sheng', year: 2020, shop: 714, house: 0, low: 357, costYuanPerG: 1.2, priceUsd: 0.6, uncosted: true }],
};

export function waitingOnlyProducts(): Product[] {
  return SUPPLIERS.flatMap(supplier => (WAITING_SEEDS[supplier.code] ?? []).map(seed => product(seed, supplier)));
}

// ─── The Library ────────────────────────────────────────────────────────────

const day = (n: number) => new Date(Date.UTC(2026, 10, n, 9)).toISOString();

const tasted = (quality: number, words: Partial<TastingData> = {}): TastingData => ({
  quality,
  impression: quality >= 8 ? 'love' : quality >= 6 ? 'like' : 'neutral',
  body: ['Silky', 'Medium'],
  flavorFamilies: ['Floral', 'Fruity'],
  flavor: ['Orchid', 'Honey', 'Apricot'],
  feeling: ['Calm'],
  storageCharacter: 2,
  'liquor-color': ['Amber'],
  notes: [{ id: 'note-1', text: 'Long honey finish, the orchid comes back on the third steep.', section: 'general', capturedAt: day(20) }],
  ...words,
});

interface CardSeed {
  code: string; name: string; type: ProductType; supplier: string; created: number;
  price?: [number, number]; sample?: 'requested' | 'received' | 'tasted'; grams?: number;
  tasting?: TastingData; decision?: 'considering' | 'selected' | 'passed_on'; inStock?: boolean; given?: string;
  /** A stand-in photo from the site's own pictures, so the card shows one. */
  photo?: string;
}

const CARDS: CardSeed[] = [
  // In Stock already, chosen long ago.
  { code: 'V1T1', name: 'Jin Jun Mei', type: 'Red', supplier: 'V1', created: 2, price: [1800, 1000], tasting: tasted(8), decision: 'selected', inStock: true },
  { code: 'V1T2', name: 'Lapsang Souchong', type: 'Red', supplier: 'V1', created: 2, price: [900, 1000], tasting: tasted(7), decision: 'selected', inStock: true },
  { code: 'V17T1', name: 'Mi Lan Xiang Dancong', type: 'Oolong', supplier: 'V17', created: 3, price: [1200, 1000], tasting: tasted(9), decision: 'selected', inStock: true, given: 'honey orchid' },
  { code: 'V17T2', name: 'Ba Xian Dancong', type: 'Oolong', supplier: 'V17', created: 3, price: [1000, 1000], tasting: tasted(7), decision: 'selected', inStock: true },
  { code: 'V17T3', name: 'Rou Gui', type: 'Oolong', supplier: 'V17', created: 4, price: [1500, 1000], tasting: tasted(8), decision: 'selected', inStock: true },
  { code: 'V17T4', name: 'Da Hong Pao', type: 'Oolong', supplier: 'V17', created: 4, price: [1600, 1000], tasting: tasted(8), decision: 'selected', inStock: true, given: 'big red robe' },
  // V17's new samples, in hand, to taste.
  { code: 'V17T5', photo: '/read/porcelain-and-tea/cup-on-wood.jpg', name: 'Huang Zhi Xiang Dancong', type: 'Oolong', supplier: 'V17', created: 24, price: [900, 1000], sample: 'received', grams: 25 },
  { code: 'V17T6', photo: '/read/porcelain-and-tea/white-footed-bowl.jpg', name: 'Zhi Lan Xiang Dancong', type: 'Oolong', supplier: 'V17', created: 24, price: [1100, 1000], sample: 'received', grams: 25 },
  { code: 'V17T7', name: 'Yu Lan Xiang Dancong', type: 'Oolong', supplier: 'V17', created: 24, price: [850, 1000], sample: 'received', grams: 25 },
  { code: 'V17T8', name: 'Xing Ren Xiang Dancong', type: 'Oolong', supplier: 'V17', created: 24, price: [1200, 1000], sample: 'received', grams: 25 },
  { code: 'V17T9', name: 'Ye Lai Xiang Dancong', type: 'Oolong', supplier: 'V17', created: 24, price: [950, 1000], sample: 'received', grams: 25 },
  // Tasted, no verdict, no decision yet.
  { code: 'V17T10', photo: '/read/porcelain-and-tea/pouring.jpg', name: 'Ya Shi Xiang Dancong', type: 'Oolong', supplier: 'V17', created: 18, price: [1300, 1000], sample: 'tasted', grams: 25, tasting: { quality: 7, flavor: ['Gardenia'], notes: [] }, decision: 'considering' },
  { code: 'V17T11', name: 'Gui Hua Xiang Dancong', type: 'Oolong', supplier: 'V17', created: 18, price: [1000, 1000], sample: 'tasted', grams: 25, tasting: { quality: 6, flavor: ['Osmanthus'], notes: [] }, decision: 'considering' },
  { code: 'V1T5', photo: '/read/porcelain-and-tea/teapot-on-gold-dish.jpg', name: 'Zheng Shan Xiao Zhong', type: 'Red', supplier: 'V1', created: 16, price: [1400, 1000], sample: 'tasted', grams: 20, tasting: { quality: 8, flavor: ['Pine smoke'], notes: [] }, decision: 'considering' },
  { code: 'V1T6', name: 'Bai Hao Yin Zhen', type: 'White', supplier: 'V1', created: 16, price: [2600, 1000], sample: 'tasted', grams: 20, tasting: { quality: 5, flavor: ['Hay'], notes: [] }, decision: 'considering' },
  { code: 'V1T7', name: 'Shou Mei Cake', type: 'White', supplier: 'V1', created: 22, price: [380, 357], sample: 'received', grams: 20 },
  { code: 'V37T4', name: 'Bulang Gushu', type: 'Sheng', supplier: 'V37', created: 12, price: [1800, 357], decision: 'considering' },
  // One of each of Waiting's other steps: an arrival to approve, a Stock tea never counted, one with no cost.
  { code: 'V40T4', photo: '/home/standin-tea.webp', name: 'Liu An Lao Cha', type: 'Dark', supplier: 'V40', created: 14, price: [1100, 500], tasting: tasted(8), decision: 'selected' },
  { code: 'V40T5', photo: '/read/porcelain-and-tea/jar-in-hand.jpg', name: 'Tian Jian', type: 'Dark', supplier: 'V40', created: 6, price: [800, 1000], tasting: tasted(7), decision: 'selected', inStock: true },
  { code: 'V37T6', photo: '/read/porcelain-and-tea/gold-seam-bowl.jpg', name: 'Jingmai Gushu', type: 'Sheng', supplier: 'V37', created: 6, price: [430, 357], tasting: tasted(8), decision: 'selected', inStock: true },
  // Chosen, not in Stock: one with no amount yet, one already ordered (previewSession seeds its order).
  { code: 'V1T8', photo: '/read/porcelain-and-tea/cup-on-wood.jpg', name: 'Bai Mu Dan', type: 'White', supplier: 'V1', created: 20, price: [1200, 1000], tasting: tasted(8), decision: 'selected' },
  { code: 'V1T9', photo: '/read/porcelain-and-tea/pouring.jpg', name: 'Qimen Hao Ya', type: 'Red', supplier: 'V1', created: 19, price: [1500, 1000], tasting: tasted(8), decision: 'selected' },
  // Ordered and on their way, one on each leg (ORDERED below holds their orders and the shop's logistics rows).
  { code: 'V1T10', photo: '/read/porcelain-and-tea/teapot-on-gold-dish.jpg', name: 'Dian Hong Jin Ya', type: 'Red', supplier: 'V1', created: 21, price: [1100, 1000], tasting: tasted(8), decision: 'selected' },
  { code: 'V37T7', photo: '/read/porcelain-and-tea/white-footed-bowl.jpg', name: 'Bingdao Huang Pian', type: 'Sheng', supplier: 'V37', created: 9, price: [520, 357], tasting: tasted(8), decision: 'selected' },
  { code: 'V37T8', photo: '/read/porcelain-and-tea/jar-in-hand.jpg', name: 'Nannuo Shou', type: 'Shou', supplier: 'V37', created: 5, price: [380, 357], tasting: tasted(7), decision: 'selected' },
  { code: 'V37T5', name: 'Lincang Wild', type: 'Sheng', supplier: 'V37', created: 10, price: [700, 357], decision: 'passed_on', tasting: { quality: 4, notes: [] } },
];

export function seedEntries(): TeaCompassEntry[] {
  return CARDS.map(card => {
    const supplier = SUPPLIERS.find(s => s.code === card.supplier)!;
    const number = Number(card.code.slice(supplier.code.length + 1));
    return toCamelCase({
      id: `card-${card.code.toLowerCase()}`,
      name: card.name,
      givenName: card.given ?? null,
      type: card.type,
      category: 'tea',
      status: card.inStock ? 'in_stock' : card.decision === 'passed_on' ? 'pass' : 'noted',
      vendorId: supplier.id,
      linkedCustomerId: supplier.id,
      vendorName: supplier.name,
      vendorTeaNumber: number,
      priceAmount: card.price?.[0],
      priceCurrency: 'Yuan',
      pricePerUnitGrams: card.price?.[1],
      sampleState: card.sample ?? null,
      sampleGrams: card.grams,
      tasting: card.tasting,
      tastingHistory: card.tasting ? [{ id: `taste-${card.code}`, data: card.tasting, date: day(card.created + 1) }] : [],
      decision: card.decision ?? null,
      verdict: card.inStock ? card.tasting?.impression ?? null : null,
      draftProductId: card.inStock ? `tea-${card.code.toLowerCase()}` : undefined,
      photos: card.photo ? [card.photo] : [],
      notes: '',
      createdAt: day(card.created),
      updatedAt: day(card.created),
    });
  });
}

/**
 * Orders already placed, one tea on each leg of the way here. `order` and
 * `shipment` are shaped like the shop's own rows (`purchase_logistics`,
 * `logistics_shipments` and its lines), as `/api/logistics` gives them.
 */
interface OrderedSeed {
  purchaseId: string; supplier: string; code: string; grams: number; yuanPerGram: number; placed: number;
  order: Pick<LogisticsOrder, 'inbound_courier' | 'inbound_tracking_number' | 'logistics_arrived_at'>;
  shipment?: Pick<LogisticsShipment, 'id' | 'state' | 'mode' | 'tracking_number' | 'eta' | 'dispatched_at'> & { received?: boolean };
}
const FORWARDER = { logistics_company_id: 'forwarder-preview', logistics_company_name: 'Guangzhou forwarder' };
export const ORDERED: OrderedSeed[] = [
  // Leg 1: the supplier has sent it to the forwarder.
  { purchaseId: 'po-v1-b', supplier: 'V1', code: 'V1T10', grams: 500, yuanPerGram: 1.1, placed: 27,
    order: { inbound_courier: 'SF', inbound_tracking_number: 'SF1482007364821', logistics_arrived_at: null } },
  // The forwarder has it, on a sea shipment not yet sent.
  { purchaseId: 'po-v37-b', supplier: 'V37', code: 'V37T7', grams: 714, yuanPerGram: 1.46, placed: 18,
    order: { inbound_courier: 'ZTO', inbound_tracking_number: '78300521177', logistics_arrived_at: day(24) },
    shipment: { id: 'ship-draft', state: 'draft', mode: 'sea', tracking_number: null, eta: null, dispatched_at: null } },
  // Leg 2: at sea.
  { purchaseId: 'po-v1-a', supplier: 'V1', code: 'V1T9', grams: 500, yuanPerGram: 1.5, placed: 12,
    order: { inbound_courier: 'SF', inbound_tracking_number: 'SF1480911420377', logistics_arrived_at: day(16) },
    shipment: { id: 'ship-sea', state: 'in_transit', mode: 'sea', tracking_number: 'GZ260118', eta: '2026-12-14', dispatched_at: day(20) } },
  // Leg 3: here, to review into Stock.
  { purchaseId: 'po-v37-a', supplier: 'V37', code: 'V37T8', grams: 1071, yuanPerGram: 1.06, placed: 3,
    order: { inbound_courier: 'ZTO', inbound_tracking_number: '78300400912', logistics_arrived_at: day(6) },
    shipment: { id: 'ship-landed', state: 'received', mode: 'sea', tracking_number: 'GZ260104', eta: '2026-11-28', dispatched_at: day(8), received: true } },
];
export const orderedEntryId = (seed: OrderedSeed) => `card-${seed.code.toLowerCase()}`;

/** The shop's logistics list for those orders. */
export function previewLogistics(): LogisticsTracking {
  const supplierOf = (seed: OrderedSeed) => SUPPLIERS.find(s => s.code === seed.supplier)!;
  return {
    orders: ORDERED.map(seed => ({ purchase_id: seed.purchaseId, receipt_id: null, vendor_name: supplierOf(seed).name, ...FORWARDER, ...seed.order, lines: [] })),
    shipments: ORDERED.filter(seed => seed.shipment).map(seed => {
      const { received, ...shipment } = seed.shipment!;
      return {
        ...shipment, ...FORWARDER, outbound_courier: null, created_at: day(seed.placed + 4), freight: null, freight_total: null, freight_estimated: false, freight_issue: null,
        lines: [{ id: `${shipment.id}-line`, shipment_id: shipment.id, purchase_id: seed.purchaseId, receipt_line_id: `${seed.purchaseId}-receipt`, product_id: '', product_name: CARDS.find(card => card.code === seed.code)!.name,
          unit: 'g' as const, quantity: seed.grams, received_quantity: received ? seed.grams : 0, weight_kg: seed.grams / 1000, weight_estimated: false, volume_m3: null, volume_estimated: false,
          image_url: null, source_url: null, original_cost_amount: seed.grams * seed.yuanPerGram, original_cost_currency: 'Yuan', allocated_freight: null }],
      };
    }),
    services: [],
  };
}

/** The suppliers as the customers endpoint gives them. */
export function supplierRows() {
  return SUPPLIERS.map(s => ({
    id: s.id, name: s.name, type: 'supplier', vendor_code: s.code, preferred_currency: 'Yuan',
    whatsapp: s.code === 'V37' ? undefined : '+86 000 0000',
    tags: '["vendor"]', contacts: '[]', created_at: day(1), updated_at: day(1),
  }));
}

/** A Product as the products endpoint gives it, for the Library's own read of Stock. */
export function productRow(p: Product, cardId?: string) {
  return {
    id: p.id, product_name: p.productName, given_name: p.givenName, type: p.type, year: p.year,
    origin_country: p.originCountry, origin_region: p.originRegion, vendor: p.vendor, vendor_id: p.vendorId,
    price_per_gram_usd: p.pricePerGramUSD, cost_per_gram_usd: p.costPerGramUSD, cost_amount: p.costAmount,
    cost_currency: p.costCurrency, cost_currency_source: p.costCurrencySource, quantity_purchased: p.quantityPurchased,
    stock_grams: p.stockGrams, low_stock_threshold: p.lowStockThreshold, stock_known_at: p.stockKnownAt,
    stock_verified_at: p.stockVerifiedAt, description: p.description, image_url: p.imageUrl, status: p.status,
    is_public: p.isPublic ? 1 : 0, shown_in_shop: p.shownInShop ? 1 : 0, can_reorder: 1, is_personal: 0,
    inventory_purpose: 'working', source_compass_entry_id: cardId ?? null, tasting_notes: '[]',
  };
}

// ─── What others left in Waiting ────────────────────────────────────────────

/** An arrival an agent recorded, waiting for a yes. */
export const WAITING_ARRIVALS = [{
  id: 'arrival-v40t4', compass_entry_id: 'card-v40t4', product_id: null, product_name: null, purpose: 'working', quantity: 500, unit: 'g',
  acquisition_kind: 'purchase', created_at: day(26), tea_name: 'Liu An Lao Cha', vendor_name: 'Lao Liu An', status: 'pending', idempotency_key: 'preview-arrival', ledger_id: null,
}];

/** One find from an agent. */
export const WAITING_FINDS = [{
  batch_id: 'find-wuyi', found_by: 'Your agent', url: null, vendor: 'Wuyi Star', contact: null, note: null, found_at: day(25),
  teas: [
    { id: 'find-1', name: 'Shui Xian', category: 'tea', type: 'Oolong', year: 2024, price: { amount: 900, currency: 'Yuan', per_grams: 1000 }, note: null },
    { id: 'find-2', name: 'Qi Lan', category: 'tea', type: 'Oolong', year: 2024, price: { amount: 1100, currency: 'Yuan', per_grams: 1000 }, note: null },
  ],
}];

/** A card another taster shared. */
export const WAITING_SHARES = [{
  id: 'share-tgy', tea_key: 'tie-guan-yin', shared_metadata: { name: 'Tie Guan Yin', type: 'Oolong', year: 2025 }, source_user_name: 'Mei Lin',
}];

export const WAITING_TODOS = [
  { id: 'todo-1', text: 'Ask about the 2018 cakes', compass_entry_id: null, vendor_id: 'vendor-v1', from_agent: null, created_at: day(23), tea_name: null, vendor_name: 'Huang Wei' },
  { id: 'todo-2', text: 'Photograph the new Dancong bags', compass_entry_id: null, vendor_id: null, from_agent: null, created_at: day(24), tea_name: null, vendor_name: null },
];

/** A price list brought in and not yet confirmed. */
export const WAITING_IMPORTS = [{
  batch: { id: 'import-jpt', title: 'Jingpintang price list', review_state: 'reviewing', journey_id: null, visit_id: null, analysis_state: 'complete' },
  sources: [], groups: [],
  items: ['Song Zhong Dancong', 'Tong Tian Xiang Dancong'].map((name, position) => ({
    id: `import-item-${position}`, batch_id: 'import-jpt', source_id: null, position, category: 'tea', name, raw_text: name,
    parsed_data: { name }, confidence: 0.6, uncertainty: {}, review_state: 'pending', compass_entry_id: null, reserved_compass_entry_id: `card-import-${position}`,
  })),
}];
