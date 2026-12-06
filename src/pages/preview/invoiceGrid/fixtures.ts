// Made-up sellers, teas and unpaid invoices for the invoice grid preview
// (/preview/invoice-grid). Nothing here is the shop's own data.
import type { Product } from '../../../admin/types';
import type { EligibleSalesProduct } from '../../../lib/api';
import { buildEligibleQuickInvoiceSuggestions, type EligibleQuickInvoiceSuggestion } from '../../../admin/components/QuickInvoiceModal';

export interface Seller { code: string; name: string; place: string }

export const SELLERS: Seller[] = [
  { code: 'V1', name: 'Huang Wei', place: 'Yiwu' },
  { code: 'V2', name: 'Chen Mei', place: 'Wuyi' },
  { code: 'V3', name: 'Lao Zhang', place: 'Menghai' },
  { code: 'V4', name: 'Lin Family', place: 'Fuding' },
  { code: 'V5', name: 'Wu Jing', place: 'Fengqing' },
  { code: 'V7', name: 'Xu Studio', place: 'Yixing' },
];

/** The order the type tiles are drawn in. */
export const TYPE_ORDER = ['Sheng Puer', 'Shou Puer', 'Oolong', 'White', 'Red', 'Green', 'Teaware'];

// seller, number, name, type, year, price (a gram, or each), stock, origin, form, piece grams
type Row = [string, number, string, string, number | null, number, number, string, ('Cake' | 'Loose')?, number?];
const ROWS: Row[] = [
  ['V1', 1, 'Yiwu Gushu', 'Sheng Puer', 2015, 1.7, 1420, 'Yiwu, Yunnan', 'Cake', 357],
  ['V1', 2, 'Mahei Old Tree', 'Sheng Puer', 2019, 0.95, 860, 'Mahei, Yunnan', 'Cake', 200],
  ['V1', 3, 'Guafengzhai', 'Sheng Puer', 2012, 2.4, 357, 'Yiwu, Yunnan', 'Cake', 357],
  ['V1', 4, 'Yiwu Maocha', 'Sheng Puer', 2023, 0.55, 640, 'Yiwu, Yunnan'],
  ['V1', 5, 'Luoshuidong', 'Sheng Puer', 2017, 1.2, 0, 'Yiwu, Yunnan', 'Cake', 357],
  ['V2', 1, 'Lotus Rougui', 'Oolong', 2009, 1.35, 310, 'Wuyi Mountains, Fujian'],
  ['V2', 2, 'Meizhan Yancha', 'Oolong', 1990, 2.6, 85, 'Wuyi Mountains, Fujian'],
  ['V2', 3, 'Golden Nectar', 'Oolong', 2004, 1.9, 240, 'Wuyi Mountains, Fujian'],
  ['V2', 4, 'Shuixian Old Bush', 'Oolong', 2021, 0.8, 520, 'Wuyi Mountains, Fujian'],
  ['V2', 5, 'Zhengshan Xiaozhong', 'Red', 2024, 0.6, 400, 'Tongmu, Fujian'],
  ['V3', 1, 'Menghai Ripe Brick', 'Shou Puer', 2008, 0.45, 2000, 'Menghai, Yunnan'],
  ['V3', 2, 'Old Camphor Shou', 'Shou Puer', 1998, 1.5, 180, 'Menghai, Yunnan'],
  ['V3', 3, 'Bulang Sheng', 'Sheng Puer', 2016, 0.7, 714, 'Bulang, Yunnan', 'Cake', 357],
  ['V3', 4, 'Gong Ting Loose', 'Shou Puer', 2018, 0.3, 950, 'Menghai, Yunnan'],
  ['V4', 1, 'Silver Needle', 'White', 2022, 1.1, 300, 'Fuding, Fujian'],
  ['V4', 2, 'Aged Shou Mei', 'White', 2014, 0.5, 1050, 'Fuding, Fujian', 'Cake', 350],
  ['V4', 3, 'Bai Mudan', 'White', 2020, 0.65, 420, 'Fuding, Fujian'],
  ['V4', 4, 'Ya Bao Cake', 'White', 2021, 0.75, 400, 'Dehong, Yunnan', 'Cake', 200],
  ['V5', 1, 'Dianhong Gold Bud', 'Red', 2024, 0.5, 600, 'Fengqing, Yunnan'],
  ['V5', 2, 'Mahei Gushu Red', 'Red', 2022, 0.9, 260, 'Mahei, Yunnan'],
  ['V5', 3, 'Mingqian Longjing', 'Green', 2025, 1.6, 150, 'Hangzhou, Zhejiang'],
  ['V5', 4, 'Biluochun', 'Green', 2025, 1.2, 120, 'Suzhou, Jiangsu'],
  ['V7', 1, 'Zisha Shipiao 140 ml', 'Teaware', null, 180, 2, 'Yixing, Jiangsu'],
  ['V7', 2, 'Celadon Cup', 'Teaware', null, 15, 12, 'Longquan, Zhejiang'],
  ['V7', 3, 'Gaiwan 110 ml', 'Teaware', null, 28, 6, 'Jingdezhen, Jiangxi'],
];

function product([seller, number, name, type, year, price, stock, origin, form, piece]: Row): Product {
  const ware = type === 'Teaware';
  return {
    id: `p-${seller}-${number}`, type, form: ware ? undefined : form ?? 'Loose', pieceWeightG: piece,
    givenName: name, productName: name, year: year ?? undefined, originCountry: 'China', originRegion: origin,
    pricePerGramUSD: ware ? null : price, fixedRetailPriceUSD: ware ? price : null, costPerGramUSD: null, costAmount: null,
    stockGrams: ware ? 0 : stock, quantityUnits: ware ? stock : undefined, lowStockThreshold: 0,
    description: '', tastingNotes: [], imageUrl: '', vendor: SELLERS.find(s => s.code === seller)?.name,
    status: 'Active', costCurrency: 'Yuan', quantityPurchased: 0, isPersonal: false, canReorder: true, isPublic: true, shownInShop: true,
  } as unknown as Product;
}

export const PRODUCTS = ROWS.map(product);
export const ELIGIBLE: EligibleSalesProduct[] = ROWS.map(([seller, number, name, type, , , stock]) => ({
  quantity_unit: type === 'Teaware' ? 'unit' : 'g', product_id: `p-${seller}-${number}`, product_name: name,
  owner_id: null, owner_name: null, physical_quantity: stock, held_quantity: 0, available_quantity: stock,
  price_floor: null, grant_id: null, permission_reason: 'account_owner',
  short_code: `${seller}${type === 'Teaware' ? 'O' : 'T'}${number}`, vendor_name: SELLERS.find(s => s.code === seller)?.name ?? null,
}));

/** The same shape the New Invoice sheet reads, built by its own function. */
export const TEAS: EligibleQuickInvoiceSuggestion[] = buildEligibleQuickInvoiceSuggestions(PRODUCTS, ELIGIBLE);
export const teaById = new Map(TEAS.map(tea => [tea.productId, tea]));
export const teaByCode = (code: string) => TEAS.find(tea => tea.code === code.toUpperCase());

export interface OpenInvoice { number: string; customer: string; date: string; lines: Array<{ code: string; grams: number }> }
/** Unpaid invoices that can be opened by number and added to. */
export const OPEN_INVOICES: OpenInvoice[] = [
  { number: 'TJB-00008', customer: 'Daniel Ko', date: '4 Dec', lines: [{ code: 'V2T1', grams: 50 }] },
  { number: 'TJB-00007', customer: 'Mei Lin', date: '2 Dec', lines: [{ code: 'V1T2', grams: 100 }, { code: 'V4T1', grams: 25 }] },
  { number: 'TJB-00005', customer: 'Sari Wijaya', date: '28 Nov', lines: [{ code: 'V3T1', grams: 200 }, { code: 'V7O2', grams: 2 }] },
];
export const NEW_INVOICE_NUMBER = 'TJB-00009';
