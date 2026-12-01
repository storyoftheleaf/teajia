// The preview's own signed-in shop: a made-up owner on a made-up account, so
// Curate draws as it does for Adrian (Scan, Share, the header mic) and its
// saves go through the shop's own sync. The token is never sent anywhere: the
// page answers every API call itself (installStub.ts), and the Library's
// cards live in this file's in-memory "server", which a reload starts again.
import { registerPreviewAnswer, previewKeepsStorage } from './installStub';
import { ORDERED, orderedEntryId, previewLogistics, seedEntries, SUPPLIERS, supplierRows, WAITING_ARRIVALS, WAITING_FINDS, WAITING_IMPORTS, WAITING_SHARES, WAITING_TODOS } from './fixtures';
import { hydrateCompassEntries, toCamelCase } from '../../../lib/teaCompassSync';
import { useTeaCompassStore } from '../../../lib/teaCompassStore';
import { useAppStore } from '../../../lib/store';
import { useLedgerStore } from '../../../lib/ledgerStore';
import { useSampleStore } from '../../../samples/sampleStore';
import { useSampleCartStore } from '../../../samples/sampleCartStore';
import type { TeaSample, SampleSet } from '../../../samples/types';

export const PREVIEW_ACCOUNT = 'account-preview';
export const PREVIEW_USER = 'user-preview';

const b64 = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const claims = {
  sub: PREVIEW_USER, email: 'owner@preview.invalid', role: 'owner', platform_role: 'platform_owner', name: 'Preview owner',
  exp: 4102444800, active_account_id: PREVIEW_ACCOUNT,
  memberships: [{ account_id: PREVIEW_ACCOUNT, account_name: 'Preview tea shop', role: 'owner' }],
};
const TOKEN = `${b64({ alg: 'none', typ: 'JWT' })}.${b64(claims)}.preview`;

type Row = Record<string, unknown> & { id: string };
const rows = new Map<string, Row>();
for (const entry of seedEntries()) {
  rows.set(entry.id, { ...entry, synced: true } as unknown as Row);
}

function save(list: unknown): string[] {
  const ids: string[] = [];
  for (const raw of Array.isArray(list) ? list : []) {
    if (!(raw as Row)?.id) continue;
    // Kept in the Library's own (camelCase) shape, so a read gives back what was sent.
    const row = toCamelCase(raw as Row) as unknown as Row;
    rows.set(row.id, { ...(rows.get(row.id) ?? {}), ...row, synced: true });
    ids.push(row.id);
  }
  return ids;
}

registerPreviewAnswer((method, url, body) => {
  const path = url.pathname;
  if (path === '/api/auth/refresh') return { token: TOKEN };
  if (path === '/api/compass/entries' && method === 'GET') return { entries: [...rows.values()] };
  if (path === '/api/compass/sync' && method === 'POST') return { syncedIds: save(body.entries) };
  const saveOne = /^\/api\/compass\/entries\/([^/]+)\/save$/.exec(path);
  if (saveOne && method === 'POST') return { syncedIds: save([body.entry]), noteIds: [], sessionIds: [] };
  const one = /^\/api\/compass\/entries\/([^/]+)$/.exec(path);
  if (one && method === 'DELETE') { rows.delete(decodeURIComponent(one[1])); return { ok: true }; }
  if (one && (method === 'PUT' || method === 'PATCH')) { save([{ id: decodeURIComponent(one[1]), ...body }]); return { entry: rows.get(decodeURIComponent(one[1])), ok: true }; }
  if (path === '/api/compass/incoming') return { shares: WAITING_SHARES };
  if (path === '/api/notes' && method === 'GET') return { notes: [] };
  // Orders, receipts and imports start empty; what the page drafts stays on the page.
  if (method === 'GET' && (path === '/api/purchase-orders' || path === '/api/inventory/receipts')) return [];
  if (method === 'GET' && path === '/api/curate/receipt-proposals') {
    // Asked for one tea (the capture card, the tea panel): only that tea's arrival.
    const entryId = url.searchParams.get('compass_entry_id');
    return { pending: entryId ? WAITING_ARRIVALS.filter(arrival => arrival.compass_entry_id === entryId) : WAITING_ARRIVALS };
  }
  if (method === 'GET' && path === '/api/curate/suggestions') return { waiting: WAITING_FINDS };
  if (method === 'GET' && path === '/api/curate/todos') return { todos: WAITING_TODOS };
  if (method !== 'GET' && path.startsWith('/api/curate/todos')) return { ok: true };
  if (method === 'GET' && path === '/api/curate/drive') return { connected: true, needs_reconnect: true };
  if (method === 'GET' && path === '/api/purchase-orders/tracking') return { rows: [] };
  // Where each ordered tea is: the shop's own two legs, from the fixtures.
  if (method === 'GET' && path === '/api/logistics') return previewLogistics();
  if (method === 'GET' && path === '/api/curate/imports') return { imports: WAITING_IMPORTS };
  if (method === 'GET' && path === `/api/accounts/${PREVIEW_ACCOUNT}`) return { account: { id: PREVIEW_ACCOUNT, name: 'Preview tea shop', default_shipping_rate_per_kg: 85, default_currency: 'Yuan' } };
  if (method === 'GET' && path === '/api/curate/attachments') return [];
  const supplier = /^\/api\/customers\/([^/]+)$/.exec(path);
  if (supplier && method === 'GET') return supplierRows().find(row => row.id === decodeURIComponent(supplier[1])) ?? null;
  // "Stock" on a tea: a private Draft product, as the shop's promote gives back.
  const promote = /^\/api\/compass\/entries\/([^/]+)\/promote$/.exec(path);
  if (promote && method === 'POST') {
    const id = decodeURIComponent(promote[1]);
    const card = rows.get(id);
    const productId = `draft-${id}`;
    if (card) rows.set(id, { ...card, draftProductId: productId });
    return { id: productId, product: { id: productId, product_name: card?.name ?? 'Tea', status: 'draft', stock_grams: 0 }, alreadyPromoted: false };
  }
  if (method === 'GET' && path === '/api/curate/history') return { history: [] };
  return undefined;
});

const day = (n: number) => new Date(Date.UTC(2026, 10, n)).toISOString();

/** One batch of four Dancong samples, as the Samples sheet's lower half lists it. */
function seedSamples() {
  const set: SampleSet = {
    id: 'batch-dancong', accountId: PREVIEW_ACCOUNT, name: 'Dancong samples, November', sourceName: 'Jingpintang', sourceId: 'vendor-v17',
    sampleIds: [], purpose: 'sourcing', createdAt: day(18), updatedAt: day(24), synced: true,
  };
  const rows: Array<[string, string, TeaSample['status']]> = [
    ['v17t10', 'Ya Shi Xiang Dancong', 'tasted'], ['v17t11', 'Gui Hua Xiang Dancong', 'ordering'],
    ['v17t5', 'Huang Zhi Xiang Dancong', 'untasted'], ['v17t9', 'Ye Lai Xiang Dancong', 'passed'],
  ];
  const samples = rows.map(([code, name, status]) => ({
    id: `sample-${code}`, accountId: PREVIEW_ACCOUNT, setId: set.id, name, type: 'Oolong', sourceName: 'Jingpintang', sourceId: 'vendor-v17',
    compassEntryId: `card-${code}`, grams: 25, status, tastings: [], createdAt: day(18), updatedAt: day(24), synced: true,
  }) as unknown as TeaSample);
  set.sampleIds = samples.map(sample => sample.id);
  return { set, samples };
}

/** Signs the preview's owner in, once, before Curate's stores are read. */
export function startPreviewSession(): void {
  if (!previewKeepsStorage()) return;
  try { window.localStorage.setItem('teajia_token', TOKEN); } catch { /* the page's own storage */ }
  const store = useAppStore.getState();
  if (store.activeAccountId === PREVIEW_ACCOUNT) return;
  store.setActiveUserId(PREVIEW_USER);
  store.setMemberships(claims.memberships as never);
  store.setPlatformRole('platform_owner');
  store.setActiveAccountId(PREVIEW_ACCOUNT);
  // The cards the round-2 screens put in the store unscoped are theirs, not the shop's.
  if (!useTeaCompassStore.getState().accountScopeId) useTeaCompassStore.setState({ entries: [] });
  useTeaCompassStore.getState().switchAccount(PREVIEW_ACCOUNT, PREVIEW_USER);
  void hydrateCompassEntries(PREVIEW_ACCOUNT);
  // The Samples pill, its sheet and Orders, with something in each.
  const ledger = useLedgerStore.getState();
  ledger.switchAccount(PREVIEW_ACCOUNT);
  if (useLedgerStore.getState().transactions.length === 0) {
    const order = ledger.createTransaction('purchase', 'Jingpintang', 'Yuan', 'vendor-v17');
    ledger.addLineItem(order, { name: 'Gui Hua Xiang Dancong', type: 'Oolong', quantityGrams: 500, pricePerUnit: 1, priceIsPerGram: true, currency: 'Yuan', compassEntryId: 'card-v17t11' });
    ledger.addLineItem(order, { name: 'Ya Shi Xiang Dancong', type: 'Oolong', quantityGrams: 250, pricePerUnit: 1.3, priceIsPerGram: true, currency: 'Yuan', compassEntryId: 'card-v17t10' });
    useLedgerStore.setState({ activeTransactionId: order });
  }
  // Orders already placed, one tea on each leg of the way here. An order this
  // device already holds is kept and only told which purchase order it is.
  for (const seed of ORDERED) {
    const entryId = orderedEntryId(seed);
    const held = useLedgerStore.getState().transactions.find(tx => tx.direction === 'purchase' && tx.status === 'confirmed' && tx.items.some(item => item.compassEntryId === entryId));
    const supplier = SUPPLIERS.find(s => s.code === seed.supplier)!;
    const card = seedEntries().find(entry => entry.id === entryId)!;
    const active = useLedgerStore.getState().activeTransactionId;
    const placed = held?.id ?? ledger.createTransaction('purchase', supplier.name, 'Yuan', supplier.id);
    if (!held) {
      ledger.addLineItem(placed, { name: card.name, type: card.type, quantityGrams: seed.grams, pricePerUnit: seed.yuanPerGram, priceIsPerGram: true, currency: 'Yuan', compassEntryId: entryId });
      ledger.confirmTransaction(placed);
    }
    useLedgerStore.setState(state => ({ activeTransactionId: active, transactions: state.transactions.map(tx => tx.id === placed
      ? { ...tx, purchaseOrderId: seed.purchaseId, shipMode: seed.shipment?.mode ?? tx.shipMode, updatedAt: held ? tx.updatedAt : day(seed.placed) } : tx) }));
  }
  useSampleStore.getState().switchAccount(PREVIEW_ACCOUNT);
  if (useSampleStore.getState().sampleSets.length === 0) {
    const { set, samples } = seedSamples();
    useSampleStore.setState({ sampleSets: [set], samples });
  }
  const cart = useSampleCartStore.getState();
  cart.switchAccount(PREVIEW_ACCOUNT);
  if (useSampleCartStore.getState().items.length === 0) {
    cart.addItem({ id: 'card-v37t4', name: 'Bulang Gushu', type: 'Sheng', vendorName: 'San He', compassEntryId: 'card-v37t4', grams: 25 });
    cart.addItem({ id: 'card-v1t6', name: 'Bai Hao Yin Zhen', type: 'White', vendorName: 'Huang Wei', compassEntryId: 'card-v1t6', grams: 10 });
  }
}
