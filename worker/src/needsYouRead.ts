import { needsYou, stockOnlyTea, type NeedsYouGroup, type NeedsYouTea } from '../../shared/needsYou/needsYou';
import { suppliersToReach, type SupplierReach } from '../../shared/needsYou/suppliersToReach';
import type { StockFacts, TeaPurchaseStatus } from '../../shared/needsYou/teaPath';
import { hasWisdomEntry } from './wisdomEntryPrompt';
import { shelfPricesFor } from './productPricing';
import { OTHER_GROUP_TITLES, type WaitingSummaryRow } from '../../shared/needsYou/kinds';

// The tea half of "what needs you", read from the shop's own rows and put
// through the same rule the Library's Waiting uses (shared/needsYou/). Two
// honest differences from the Library, said here and in the tool:
//  - An order still being drafted on the phone is not in the database, so
//    such a tea reads as "Chosen, not in Stock yet".
//  - The Tea Wisdom entries come from the committed list of approved entries
//    (wisdomEntryIds.json), so a tea on the site with none shows here as
//    "no Tea Wisdom entry yet" (Adrian, 2026-12-03).

export interface NeedsYouTeaRow { id: string; name: string }

export interface TeaNeeds {
  groups: NeedsYouGroup<NeedsYouTeaRow>[];
  finds: number;
  todos: number;
  suppliers: Array<{ id: string; name: string }>;
}

const num = (value: unknown): number | null => value == null || value === '' ? null : Number(value);
const parse = (raw: unknown): unknown => { try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; } };

function stockFacts(row: Record<string, any>, prices: ReadonlyMap<string, number | null>): StockFacts {
  return {
    costAmount: num(row.cost_amount),
    stockGrams: Number(row.stock_grams) || 0,
    pricePerGramUSD: prices.get(row.id) ?? null,
    stockVerifiedAt: row.stock_verified_at ?? null,
    quantityUnits: num(row.quantity_units),
    description: row.description ?? null,
    status: row.status ?? null,
    imageUrl: row.image_url ?? null,
    isPublic: row.is_public == null ? true : !!row.is_public,
    shownInShop: row.shown_in_shop == null ? true : !!row.shown_in_shop,
    quantityPurchased: num(row.quantity_purchased),
    type: row.type ?? null,
    inventoryPurpose: row.inventory_purpose ?? null,
    isSample: !!row.is_sample,
    isPersonal: !!row.is_personal,
  };
}

/** What Stock's own status says about buying: in stock is received, incoming is ordered. */
export function purchaseStatusOf(status: string | null): TeaPurchaseStatus {
  if (status === 'in_stock') return 'received';
  if (status === 'incoming') return 'ordered';
  return 'none';
}

function contactsOf(raw: unknown): Array<{ channel: string; handle: string | null }> {
  const list = parse(raw);
  if (!Array.isArray(list)) return [];
  return list.filter(c => c && typeof c === 'object').map((c: any) => ({ channel: String(c.channel ?? c.type ?? ''), handle: (c.handle ?? c.value ?? null) as string | null }));
}

export async function readTeaNeeds(env: { DB: D1Database }, accountId: string): Promise<TeaNeeds> {
  const [teaRows, productRows, arrivalRows, findRows, todoRows, supplierRows] = await Promise.all([
    env.DB.prepare(
      `SELECT id, name, category, status, decision, sample_state, tasting, draft_product_id, linked_customer_id, vendor_id
         FROM tea_compass_entries
        WHERE account_id = ? AND deleted_at IS NULL AND archived_at IS NULL AND merged_into_id IS NULL`
    ).bind(accountId).all<Record<string, any>>(),
    env.DB.prepare(
      `SELECT id, given_name, product_name, type, status, stock_grams, stock_verified_at, quantity_units, cost_amount, quantity_purchased,
              description, image_url, is_public, shown_in_shop, inventory_purpose, is_sample, is_personal, source_compass_entry_id
         FROM products
        WHERE account_id = ?`
    ).bind(accountId).all<Record<string, any>>(),
    env.DB.prepare(`SELECT compass_entry_id FROM curate_receipt_proposals WHERE account_id = ? AND status = 'pending' AND compass_entry_id IS NOT NULL`)
      .bind(accountId).all<{ compass_entry_id: string }>(),
    env.DB.prepare(`SELECT COUNT(DISTINCT batch_id) AS n FROM curate_suggestions WHERE account_id = ? AND state = 'waiting'`)
      .bind(accountId).first<{ n: number }>(),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM curate_todos WHERE account_id = ? AND done_at IS NULL AND deleted_at IS NULL`)
      .bind(accountId).first<{ n: number }>(),
    env.DB.prepare(
      `SELECT id, name, phone, whatsapp, contacts FROM customers
        WHERE account_id = ? AND deleted_at IS NULL AND archived_at IS NULL AND merged_into_id IS NULL`
    ).bind(accountId).all<Record<string, any>>(),
  ]);

  const entries = teaRows.results ?? [];
  const products = productRows.results ?? [];
  const arrivals = new Set((arrivalRows.results ?? []).map(row => row.compass_entry_id));
  const byId = new Map(products.map(row => [row.id as string, row]));
  const cardIds = new Set(entries.map(row => row.id as string));
  const linked = new Set(entries.map(row => row.draft_product_id).filter(Boolean) as string[]);
  // The card's own Stock record: the working one it sourced, else any it
  // sourced, else the one it was promoted to (as sharedStockRecordId reads it).
  const sourced = new Map<string, Record<string, any>[]>();
  for (const row of products) {
    if (!row.source_compass_entry_id) continue;
    const list = sourced.get(row.source_compass_entry_id) ?? [];
    list.push(row);
    sourced.set(row.source_compass_entry_id, list);
  }

  // The shelf's own price, so a tea priced from its cost is not asked for one.
  const prices = await shelfPricesFor(env, accountId, products.filter(row => row.status !== 'Archived').map(row => row.id as string));

  const teas: NeedsYouTea<NeedsYouTeaRow>[] = [];
  for (const entry of entries) {
    if (entry.status === 'pass' || entry.decision === 'passed_on') continue;
    const mine = sourced.get(entry.id) ?? [];
    const stock = mine.find(row => row.inventory_purpose !== 'sample') ?? mine[0]
      ?? (entry.draft_product_id ? byId.get(entry.draft_product_id) : undefined);
    teas.push({
      item: { id: entry.id, name: entry.name || 'Unnamed tea' },
      entry: { category: entry.category, status: entry.status, decision: entry.decision, sampleState: entry.sample_state, tasting: parse(entry.tasting) as object | null },
      stock: stock ? stockFacts(stock, prices) : null,
      purchaseStatus: purchaseStatusOf(entry.status),
      arrivalWaiting: arrivals.has(entry.id),
      wisdomEntry: stock ? hasWisdomEntry(stock.id) : undefined,
    });
  }
  for (const row of products) {
    if (row.status === 'Archived' || row.inventory_purpose === 'sample') continue;
    if (linked.has(row.id) || (row.source_compass_entry_id && cardIds.has(row.source_compass_entry_id))) continue;
    teas.push(stockOnlyTea({ id: row.id, name: row.given_name || row.product_name || 'Unnamed tea' }, stockFacts(row, prices), hasWisdomEntry(row.id)));
  }

  const supplierFacts: SupplierReach[] = (supplierRows.results ?? []).map(row => ({
    id: row.id, name: row.name || 'Unnamed supplier', phone: row.phone, whatsapp: row.whatsapp, contacts: contactsOf(row.contacts),
  }));
  const reach = suppliersToReach(supplierFacts, entries.map(entry => ({
    supplierId: entry.linked_customer_id || entry.vendor_id || null,
    rejected: entry.status === 'pass' || entry.decision === 'passed_on',
  })));

  return {
    groups: needsYou(teas),
    finds: Number(findRows?.n ?? 0),
    todos: Number(todoRows?.n ?? 0),
    suppliers: reach.map(({ id, name }) => ({ id, name })),
  };
}

/** One line on Today for one Waiting group. The order is Waiting's own:
 *  arrivals, what agents left, the tea groups, then suppliers. */
export type TeaNeedsRow = WaitingSummaryRow;

const FIRST_NAMES = 3;

export function teaNeedsRows(needs: TeaNeeds): TeaNeedsRow[] {
  const row = (id: TeaNeedsRow['id'], title: string, names: string[]): TeaNeedsRow =>
    ({ id, title, names: names.slice(0, FIRST_NAMES), more: names.length > FIRST_NAMES, count: names.length });
  const tea = (group: NeedsYouGroup<NeedsYouTeaRow>) => row(group.id, group.title, group.items.map(item => item.name));
  const arrival = needs.groups.filter(group => group.id === 'arrival').map(tea);
  const rest = needs.groups.filter(group => group.id !== 'arrival').map(tea);
  return [
    ...arrival,
    ...(needs.finds ? [row('found', OTHER_GROUP_TITLES.found, [])] : []),
    ...(needs.todos ? [row('todo', OTHER_GROUP_TITLES.todo, [])] : []),
    ...rest,
    ...(needs.suppliers.length ? [row('reach', OTHER_GROUP_TITLES.reach, needs.suppliers.map(supplier => supplier.name))] : []),
  ];
}
