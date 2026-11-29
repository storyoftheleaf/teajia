// Fake shop for the Curate and Stock UX preview (/ux-preview/curate-stock).
// Nothing here is a real tea, count, cost or supplier record.
import type { Product, ProductType } from '../../../admin/types';

export const YUAN_PER_USD = 7.2;
export const ACCOUNT_CURRENCY = 'Yuan';

export interface PreviewSupplier { code: string; name: string; id: string }

export const SUPPLIERS: PreviewSupplier[] = [
  { code: 'V1', name: 'Huang Wei', id: 'vendor-v1' },
  { code: 'V17', name: 'Jingpintang', id: 'vendor-v17' },
  { code: 'V37', name: 'San He', id: 'vendor-v37' },
  { code: 'V40', name: 'Lao Liu An', id: 'vendor-v40' },
];

export const supplierByCode = (code: string) => SUPPLIERS.find(s => s.code.toLowerCase() === code.toLowerCase()) ?? null;
export const supplierByName = (name: string) => SUPPLIERS.find(s => s.name.toLowerCase() === name.toLowerCase()) ?? null;

export interface LastOrder { grams: number; yuan: number; date: string }

/** One tea on the shelf: the real Product the Stock list draws, plus what the preview needs. */
export interface PreviewTea {
  code: string;
  supplier: string;
  nickname?: string;
  shop: number;
  house: number;
  last?: LastOrder;
  product: Product;
}

interface TeaSeed {
  code: string; name: string; type: ProductType; year?: number; nickname?: string;
  shop: number; house: number; low: number; costYuanPerG: number; priceUsd: number;
  last?: LastOrder; counted?: string;
}

function product(seed: TeaSeed, supplier: PreviewSupplier): Product {
  const grams = seed.shop + seed.house;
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
    costAmount: seed.costYuanPerG * 1000,
    stockGrams: grams,
    lowStockThreshold: seed.low,
    stockVerifiedAt: seed.counted ?? '2026-11-02T09:00:00Z',
    description: '',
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
    shownInShop: true,
    stockKnownAt: '2026-11-02T09:00:00Z',
  };
}

const SEEDS: Record<string, TeaSeed[]> = {
  V1: [
    { code: 'V1T1', name: 'Jin Jun Mei', type: 'Red', year: 2025, shop: 600, house: 220, low: 300, costYuanPerG: 1.8, priceUsd: 0.85 },
    { code: 'V1T2', name: 'Lapsang Souchong', type: 'Red', year: 2025, shop: 310, house: 0, low: 400, costYuanPerG: 0.9, priceUsd: 0.45, last: { grams: 1000, yuan: 900, date: '14 Aug' } },
    { code: 'V1T3', name: 'Huang Wei Red', type: 'Red', year: 2024, shop: 1460, house: 0, low: 500, costYuanPerG: 0.7, priceUsd: 0.35 },
    { code: 'V1T4', name: 'Bai Mu Dan', type: 'White', year: 2019, shop: 1800, house: 400, low: 500, costYuanPerG: 0.6, priceUsd: 0.32 },
  ],
  V17: [
    { code: 'V17T1', name: 'Mi Lan Xiang Dancong', nickname: 'honey orchid', type: 'Oolong', year: 2025, shop: 500, house: 140, low: 300, costYuanPerG: 1.2, priceUsd: 0.6 },
    { code: 'V17T2', name: 'Ba Xian Dancong', type: 'Oolong', year: 2025, shop: 180, house: 0, low: 250, costYuanPerG: 1.0, priceUsd: 0.5, last: { grams: 500, yuan: 500, date: '3 Sep' } },
    { code: 'V17T3', name: 'Rou Gui', type: 'Oolong', year: 2024, shop: 950, house: 0, low: 300, costYuanPerG: 1.5, priceUsd: 0.7 },
    { code: 'V17T4', name: 'Da Hong Pao', nickname: 'big red robe', type: 'Oolong', year: 2024, shop: 120, house: 0, low: 250, costYuanPerG: 1.6, priceUsd: 0.75, last: { grams: 500, yuan: 800, date: '3 Sep' } },
  ],
  V37: [
    { code: 'V37T1', name: 'Menghai Sheng', type: 'Sheng', year: 2016, shop: 1428, house: 357, low: 357, costYuanPerG: 0.8, priceUsd: 0.4 },
    { code: 'V37T2', name: 'Menghai Shou', type: 'Shou', year: 2012, shop: 1071, house: 0, low: 357, costYuanPerG: 0.5, priceUsd: 0.25 },
    { code: 'V37T3', name: 'Yiwu Spring', type: 'Sheng', year: 2021, shop: 260, house: 0, low: 357, costYuanPerG: 1.4, priceUsd: 0.65, last: { grams: 714, yuan: 1000, date: '21 Jun' } },
  ],
  V40: [
    { code: 'V40T1', name: 'Lu An Basket', type: 'Dark', year: 2008, shop: 1200, house: 300, low: 500, costYuanPerG: 1.1, priceUsd: 0.55 },
    { code: 'V40T2', name: 'Liu Bao', type: 'Dark', year: 2010, shop: 900, house: 0, low: 300, costYuanPerG: 0.9, priceUsd: 0.42 },
    { code: 'V40T3', name: 'Liu An Gua Pian', type: 'Green', year: 2025, shop: 75, house: 0, low: 200, costYuanPerG: 1.3, priceUsd: 0.6, last: { grams: 250, yuan: 325, date: '2 May' } },
  ],
};

export function seedTeas(): PreviewTea[] {
  return SUPPLIERS.flatMap(supplier => (SEEDS[supplier.code] ?? []).map(seed => ({
    code: seed.code,
    supplier: supplier.code,
    nickname: seed.nickname,
    shop: seed.shop,
    house: seed.house,
    last: seed.last,
    product: product(seed, supplier),
  })));
}

export interface PreviewSample {
  id: string;
  code: string;
  supplier: string;
  name: string;
  type: ProductType;
  grams: number;
  /** What the supplier quoted for a kilo, in yuan. */
  quoteYuanPerKg: number;
  score: number | null;
  note: string;
  decision: 'chosen' | 'rejected' | null;
}

export function seedSamples(): PreviewSample[] {
  const names: Array<[string, number]> = [
    ['Huang Zhi Xiang Dancong', 900], ['Zhi Lan Xiang Dancong', 1100], ['Yu Lan Xiang Dancong', 850],
    ['Xing Ren Xiang Dancong', 1200], ['Ye Lai Xiang Dancong', 950],
  ];
  return names.map(([name, quote], i) => ({
    id: `sample-v17t${i + 5}`,
    code: `V17T${i + 5}`,
    supplier: 'V17',
    name,
    type: 'Oolong',
    grams: 25,
    quoteYuanPerKg: quote,
    score: null,
    note: '',
    decision: null,
  }));
}

export interface ParcelLine { teaCode: string; name: string; grams: number; short: number }
export interface PreviewParcel { id: string; supplier: string; sent: string; lines: ParcelLine[]; arrived: boolean }

export function seedParcels(): PreviewParcel[] {
  return [{
    id: 'parcel-v17-1',
    supplier: 'V17',
    sent: '21 Nov',
    arrived: false,
    lines: [
      { teaCode: 'V17T3', name: 'Rou Gui', grams: 500, short: 0 },
      { teaCode: 'V17T1', name: 'Mi Lan Xiang Dancong', grams: 250, short: 0 },
      { teaCode: 'V17T2', name: 'Ba Xian Dancong', grams: 250, short: 0 },
    ],
  }];
}
