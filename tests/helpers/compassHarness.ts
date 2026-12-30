import { expect, type Page } from '@playwright/test';
import { fulfillHoldings } from './curateHoldings';
import type { Bundle } from '../../src/types';

const enc = (s: string) => Buffer.from(s).toString('base64url');
const memberships = [{ account_id: 'acct-bali', account_name: 'Teajia Bali', role: 'owner', slug: 'teajia-bali' }];
const unhandledByPage = new WeakMap<Page, string[]>();
const requestCounts = new WeakMap<Page, Map<string, number>>();
const createdCustomersByPage = new WeakMap<Page, Array<Record<string, any>>>();
const updatedCustomersByPage = new WeakMap<Page, Array<{ id: string; body: Record<string, any> }>>();
type RequestMatch = string | RegExp;
const failuresByPage = new WeakMap<Page, Array<{ match: RequestMatch; left: number }>>();
const delaysByPage = new WeakMap<Page, Array<{ match: RequestMatch; ms: number }>>();
type HarnessProduct = Record<string, any>;
const productsByPage = new WeakMap<Page, HarnessProduct[]>();
const purchaseOrdersByPage = new WeakMap<Page, Array<Record<string, any>>>();
const matches = (match: RequestMatch, key: string) => (typeof match === 'string' ? match === key : match.test(key));
export const COMPASS_TOKEN = `${enc(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${enc(JSON.stringify({ sub: 'test-admin-uid', email: 'admin@teajia.com', name: 'Test Admin', role: 'owner', platform_role: 'platform_owner', exp: Math.floor(Date.now() / 1000) + 86400, active_account_id: 'acct-bali', memberships }))}.test`;

export async function installCompassHarness(page: Page, options?: { staffBundles?: Bundle[]; sampleCart?: unknown[]; preserveSamplesOnNavigation?: boolean; preserveSampleCartOnNavigation?: boolean; compassSyncLoseResponses?: number; contextEmpty?: boolean; contextFailOnce?: boolean; contextJourneyFailOnce?: boolean; contextVisitFailOnce?: boolean; products?: unknown[]; compassEntries?: unknown[]; contextByAccount?: Record<string, { journeys: unknown[]; visits: unknown[] }>; contextAfterInitial?: { journeys: unknown[]; visits: unknown[] }; contextDelayByAccount?: Record<string, number>; customers?: Array<Record<string, any>>; todos?: unknown[]; agentSuggestions?: unknown[]; pendingReceipts?: unknown[]; inventoryReceipts?: Array<Record<string, any>>; chineseName?: string | null; chineseNameFails?: boolean; rates?: unknown[]; saidParts?: unknown[]; drive?: Record<string, unknown>; purchaseOrders?: Array<Record<string, any>>; imports?: unknown[]; failRequests?: Array<{ match: RequestMatch; times?: number }>; delayRequests?: Array<{ match: RequestMatch; ms: number }>; sampleHoldings?: Array<{ entryId: string; portions: Array<{ id: string; grams: number | null; status?: string; name?: string }> }> }) {
  const staffBundles = options?.staffBundles;
  const viewerMemberships = staffBundles ? [{ ...memberships[0], role: 'staff', bundles: staffBundles }] : memberships;
  const viewer = { id: 'test-admin-uid', email: 'admin@teajia.com', name: 'Test Admin', role: staffBundles ? 'user' : 'owner', memberships: viewerMemberships, active_account_id: 'acct-bali' };
  const token = staffBundles
    ? `${COMPASS_TOKEN.split('.')[0]}.${enc(JSON.stringify({ ...viewer, sub: viewer.id, exp: Math.floor(Date.now() / 1000) + 86400 }))}.test`
    : COMPASS_TOKEN;
  unhandledByPage.set(page, []);
  requestCounts.set(page, new Map());
  createdCustomersByPage.set(page, []);
  updatedCustomersByPage.set(page, []);
  failuresByPage.set(page, (options?.failRequests ?? []).map((f) => ({ match: f.match, left: f.times ?? Infinity })));
  delaysByPage.set(page, [...(options?.delayRequests ?? [])]);
  let uploads = 0;
  // What the real shop keeps when Curate confirms an order, proposes a receipt,
  // accepts it and puts the tea on the shelf (observed against the real worker on
  // a local sandbox database, 2026-10-09). Without these the mock answered the
  // same canned body to every call and could not tell a tea that arrives with its
  // cost from one that arrives with none.
  // Seeded orders are the shop's other devices' orders, in the columns the
  // shop's table has (items_json is a string; total_usd is NULL when the
  // order could not be converted to dollars, as the worker writes it since
  // migration 0040, and a recorded 0 stays 0).
  const purchaseOrders: Array<Record<string, any>> = (options?.purchaseOrders ?? []).map((po) => {
    let items: any[] = [];
    try { items = JSON.parse(po.items_json ?? '[]'); } catch { items = []; }
    return { ...po, items };
  });
  purchaseOrdersByPage.set(page, purchaseOrders);
  /** A purchase order as GET /api/purchase-orders sends it: the row, in the table's columns (worker/schema.sql), newest first. */
  const shopRow = (po: Record<string, any>) => ({
    id: po.id, account_id: 'acct-bali', vendor_name: po.vendor_name ?? null, vendor_id: po.vendor_id ?? null, vendor_contact: po.vendor_contact ?? null,
    items_json: po.items_json ?? '[]', total_usd: typeof po.total_usd === 'number' && Number.isFinite(po.total_usd) ? po.total_usd : null, display_currency: po.display_currency || 'USD', status: po.status || 'pending',
    message_text: po.message_text ?? null, notes: po.notes ?? null, freight_estimate_json: null,
    ship_mode: po.ship_mode ?? null, tracking_number: po.tracking_number ?? null,
    created_at: po.created_at ?? new Date().toISOString(), updated_at: po.updated_at ?? po.created_at ?? new Date().toISOString(),
  });
  const receiptProposals: Array<Record<string, any>> = [];
  const createdProducts: HarnessProduct[] = [];
  productsByPage.set(page, createdProducts);
  const acceptedStatic = new Set<string>();
  // Customers are read the way the shop sends them: contacts is an array, never a JSON string.
  const shapeCustomer = (row: Record<string, any>) => {
    let contacts: any[] = [];
    try { const v = typeof row.contacts === 'string' ? JSON.parse(row.contacts) : row.contacts; contacts = Array.isArray(v) ? v : []; } catch { contacts = []; }
    return { ...row, contacts };
  };
  // The shop's people. Vendors are the ones tagged vendor; creating one adds to this list.
  const customers: Array<Record<string, any>> = [...(options?.customers ?? [{ id: 'vendor-chen', name: 'Chen Family', tags: ['vendor'] }])];
  const sampleSets: Array<Record<string, any>> = [];
  const samples: Array<Record<string, any>> = [];
  const compassEntries: Array<Record<string, any>> = (options?.compassEntries ?? (options?.sampleCart ?? []).flatMap((raw) => {
    const item = raw as Record<string, any>;
    return item.compassEntryId ? [{
      id: item.compassEntryId, name: item.name ?? '', chinese_name: item.chineseName ?? null,
      type: item.type ?? null, vendor_name: item.vendorName ?? null, category: 'tea', status: 'noted',
      decision: null, verdict: null, sample_state: null, sample_set_id: null,
      notes: '', photos: '[]', audio_clips: '[]', created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }] : [];
  })).map((entry) => ({ ...entry }));
  await page.addInitScript(({ token, items, preserveSamplesOnNavigation, preserveSampleCartOnNavigation }) => {
    localStorage.setItem('teajia_token', token);
    localStorage.removeItem('teajia-storage');
    const hasBooted = sessionStorage.getItem('compass-harness-booted') === '1';
    if (!preserveSampleCartOnNavigation || !hasBooted) {
      localStorage.setItem('teajia-sample-cart', JSON.stringify({ state: { items }, version: 0 }));
    }
    if (!preserveSamplesOnNavigation || !hasBooted) localStorage.removeItem('teajia-samples');
    sessionStorage.setItem('compass-harness-booted', '1');
  }, {
    token,
    items: options?.sampleCart ?? [],
    preserveSamplesOnNavigation: options?.preserveSamplesOnNavigation ?? false,
    preserveSampleCartOnNavigation: options?.preserveSampleCartOnNavigation ?? false,
  });
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const accountId = route.request().headers()['x-teajia-account'] ?? 'acct-bali';
    const capturePhoto = /^\/api\/curate\/capture\/[^/]+\/photos\/[^/]+$/.test(path);
    const requestKey = `${route.request().method()} ${capturePhoto ? '/api/curate/capture-photo' : path}`;
    const counts = requestCounts.get(page)!;
    counts.set(requestKey, (counts.get(requestKey) ?? 0) + 1);
    // The fake Compass login is not a verified Read editor session. Match the
    // shared browser fixture instead of treating this unrelated check as an
    // unhandled Compass API request.
    if (requestKey === 'POST /api/read/session') return route.fulfill({ json: { editor: false } });
    // Every tasting screen asks whether the tea it opened on is a shop tea that
    // takes the person's photographs (the Teajia family). The teas in these
    // tests are Curate's and a session's, not shop teas, so the answer is the
    // worker's own refusal, and the tasting shows no camera, row or Share step.
    if (route.request().method() === 'GET' && /^\/api\/family\/teas\/[^/]+\/mine$/.test(path)) {
      return route.fulfill({ status: 404, json: { error: 'This tea is not in the shop.', code: 'product_not_found' } });
    }
    // The Stock panel asks whether this person has a personal tea chest.
    if (requestKey === 'GET /api/me/tea-chest/account') return route.fulfill({ json: { account: null } });
    // Session and sample pages read the house shop's WhatsApp number (useTeajiaWhatsApp); this shop has none.
    if (requestKey === 'GET /api/s/teajia-bali') return route.fulfill({ json: { id: 'acct-bali', slug: 'teajia-bali', name: 'Teajia Bali', whatsapp_number: null } });
    // The person icon's dot (PR 993) asks what waits on the signed-in person; nothing does here.
    if (requestKey === 'GET /api/me/needs-you') return route.fulfill({ json: { waiting: 0, seat_offers: [], guest_photos: [], tea_asks: [] } });
    // The top of Stock reads how many teas still need writing.
    if (requestKey === 'GET /api/wisdom-entry-requests') return route.fulfill({ json: { to_write: [], ready_to_list: [] } });
    // A tea in stock asks for guests' sit photos that name it; none here.
    if (route.request().method() === 'GET' && /^\/api\/products\/[^/]+\/photos-from-others$/.test(path)) {
      return route.fulfill({ json: { photos: [] } });
    }
    // The site search (GlobalSearch) reads the spaces and people lists.
    if (requestKey === 'GET /api/tea-spaces') return route.fulfill({ json: { houses: [], spaces: [] } });
    if (requestKey === 'GET /api/people') return route.fulfill({ json: { contributors: [] } });
    if (requestKey === 'GET /api/curate/ar-create/status') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ connected: false }) });
    if (requestKey === 'GET /api/curate/ar-create/links') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ links: [] }) });
    if (options?.contextFailOnce && requestKey === 'POST /api/curate/journeys' && counts.get(requestKey) === 1) {
      return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Temporary failure' }) });
    }
    if (options?.contextJourneyFailOnce && requestKey === 'GET /api/curate/journeys' && counts.get(requestKey)! <= 4) return route.fulfill({ status: 503, body: '{}' });
    if (options?.contextVisitFailOnce && requestKey === 'GET /api/curate/visits' && counts.get(requestKey)! <= 4) return route.fulfill({ status: 503, body: '{}' });
    // A request the test has told to fail answers 500, and one it has told to be slow waits first.
    const slow = delaysByPage.get(page)?.find((d) => matches(d.match, requestKey));
    if (slow) await new Promise((resolve) => setTimeout(resolve, slow.ms));
    const failing = failuresByPage.get(page)?.find((f) => f.left !== 0 && matches(f.match, requestKey));
    if (failing) {
      if (failing.left > 0) failing.left -= 1;
      return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Request failed (500)' }) });
    }
    const delay = options?.contextDelayByAccount?.[accountId] ?? 0;
    if (delay && (path === '/api/curate/journeys' || path === '/api/curate/visits')) await new Promise(resolve => setTimeout(resolve, delay));
    const scopedContext = options?.contextAfterInitial && counts.get(requestKey)! > 1
      ? options.contextAfterInitial
      : options?.contextByAccount?.[accountId];
    if (route.request().method() === 'POST' && /^\/api\/compass\/entries\/[^/]+\/save$/.test(path)) {
      const body = route.request().postDataJSON() as { entry: { id: string }; notes?: Array<{ id: string }>; sessions?: Array<{ id: string }> };
      const index = compassEntries.findIndex(candidate => candidate.id === body.entry.id);
      if (index >= 0) compassEntries[index] = { ...compassEntries[index], ...body.entry };
      else compassEntries.push({ ...body.entry });
      return route.fulfill({ json: { syncedIds: [body.entry.id], noteIds: (body.notes ?? []).map(note => note.id), sessionIds: (body.sessions ?? []).map(session => session.id) } });
    }
    if (requestKey === 'POST /api/compass/sync') {
      const body = route.request().postDataJSON() as { entries?: Array<{ id: string; sample_set_id?: string }> };
      // Like the Worker, reject a tea pointing at a batch that has not saved yet.
      if (body.entries?.some(entry => entry.sample_set_id && !sampleSets.some(set => set.id === entry.sample_set_id))) {
        return route.fulfill({ status: 404, json: { error: 'Sample set not found' } });
      }
      for (const entry of body.entries ?? []) {
        const index = compassEntries.findIndex(candidate => candidate.id === entry.id);
        if (index >= 0) compassEntries[index] = { ...compassEntries[index], ...entry };
        else compassEntries.push({ ...entry });
      }
      if (counts.get(requestKey)! <= (options?.compassSyncLoseResponses ?? 0)) {
        return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Compass sync response was lost' }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ syncedIds: (body.entries ?? []).map(entry => entry.id) }) });
    }
    // A tea opened in Stock shows its last stock changes; these tests record none.
    if (requestKey === 'GET /api/stock-ledger') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: [], total: 0 }) });
    }
    if (requestKey === 'GET /api/customers') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(customers.map(shapeCustomer)) });
    }
    if (requestKey === 'POST /api/customers') {
      const input = route.request().postDataJSON() as Record<string, any>;
      const row = { ...input, id: `customer-created-${customers.length + 1}` };
      customers.push(row);
      createdCustomersByPage.get(page)?.push(input);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: row.id }) });
    }
    // Saving a field on a vendor: the way the shop's server does it, a handle
    // (wechat, instagram) is folded into the contacts list and a contacts list
    // sent in a body REPLACES the stored one.
    // The vendor page reads what a vendor's teas sold for and their orders
    // (since #460). A vendor in these tests has neither, so both are empty.
    if (route.request().method() === 'GET' && /^\/api\/customers\/[^/]+\/(product-sales|orders)$/.test(path)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    }
    const customerPut = path.match(/^\/api\/customers\/([^/]+)$/);
    if (customerPut && route.request().method() === 'PUT') {
      const index = customers.findIndex((row) => row.id === customerPut[1]);
      if (index < 0) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Customer not found' }) });
      const body = { ...(route.request().postDataJSON() as Record<string, any>) };
      const parse = (raw: unknown): any[] => { try { const v = typeof raw === 'string' ? JSON.parse(raw) : raw; return Array.isArray(v) ? v : []; } catch { return []; } };
      let contacts = parse(body.contacts ?? customers[index].contacts);
      let touched = Array.isArray(body.contacts);
      for (const channel of ['wechat', 'instagram']) {
        if (!(channel in body)) continue;
        contacts = contacts.filter((c) => c.channel !== channel);
        if (body[channel]) contacts.push({ channel, handle: body[channel] });
        delete body[channel];
        touched = true;
      }
      if (touched) body.contacts = JSON.stringify(contacts);
      customers[index] = { ...customers[index], ...body };
      updatedCustomersByPage.get(page)?.push({ id: customerPut[1], body: route.request().postDataJSON() });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    }
    // The shop's server lifts a handle back out of contacts when it reads a customer.
    const customerMatch = path.match(/^\/api\/customers\/([^/]+)$/);
    if (customerMatch && route.request().method() === 'GET') {
      const found = customers.find((row) => row.id === customerMatch[1]);
      const lifted = found ? shapeCustomer(found) : found;
      if (lifted) {
        let list: any[] = [];
        try { const v = typeof lifted.contacts === 'string' ? JSON.parse(lifted.contacts) : lifted.contacts; list = Array.isArray(v) ? v : []; } catch { list = []; }
        for (const channel of ['wechat', 'instagram']) if (!lifted[channel]) { const hit = list.find((c) => c.channel === channel && c.handle); if (hit) lifted[channel] = hit.handle; }
      }
      return route.fulfill({ status: found ? 200 : 404, contentType: 'application/json', body: JSON.stringify(lifted ?? { error: 'Customer not found' }) });
    }
    if (requestKey === 'GET /api/compass/entries') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ entries: compassEntries }) });
    }
    // As handleDeleteCompassEntry answers: 404 for an unknown id, success otherwise.
    const entryDelete = path.match(/^\/api\/compass\/entries\/([^/]+)$/);
    if (entryDelete && route.request().method() === 'DELETE') {
      const index = compassEntries.findIndex((row) => row.id === entryDelete[1]);
      if (index < 0) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Compass entry not found' }) });
      compassEntries.splice(index, 1);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    }
    if (requestKey === 'GET /api/admin/sample-sets') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sets: sampleSets }) });
    }
    if (requestKey === 'GET /api/admin/samples') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ samples }) });
    }
    if (requestKey === 'POST /api/admin/sample-sets') {
      const input = route.request().postDataJSON() as Record<string, any>;
      const now = new Date().toISOString();
      const row = { ...input, account_id: accountId, created_at: now, updated_at: now };
      sampleSets.push(row);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(row) });
    }
    if (requestKey === 'POST /api/admin/samples') {
      const input = route.request().postDataJSON() as Record<string, any>;
      const now = new Date().toISOString();
      const entry = input.compass_entry_id ? compassEntries.find(entry => entry.id === input.compass_entry_id) : undefined;
      if (input.compass_entry_id && !entry) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Curate entry not found' }) });
      let setId = input.set_id;
      if (entry) {
        // Quick Add names its saved batch. Only an unassigned tea needs the supplier fallback.
        setId = entry.sample_set_id ?? `vendor-set-${entry.vendor_id ?? entry.vendor_name ?? 'unassigned'}`;
        if (!sampleSets.some(set => set.id === setId)) sampleSets.push({ id: setId, name: `Sample list — ${entry.vendor_name ?? 'Unassigned'}`, source_id: entry.vendor_id, source_name: entry.vendor_name, purpose: 'sourcing', account_id: accountId, created_at: now, updated_at: now });
      }
      const previous = entry ? samples.find(sample => sample.compass_entry_id === entry.id) : samples.find(sample => sample.id === input.id);
      const row = previous ?? { ...input, id: entry ? `canonical-sample-${entry.id}` : input.id, set_id: setId, account_id: accountId, created_at: now, updated_at: now, tastings: [] };
      if (!previous) samples.push(row);
      if (entry) Object.assign(entry, { sample_state: row.status === 'requested' ? 'requested' : ['received', 'untasted'].includes(row.status) ? 'received' : 'tasted', sample_set_id: row.set_id, updated_at: now });
      return route.fulfill({ status: previous ? 200 : 201, contentType: 'application/json', body: JSON.stringify(row) });
    }
    const sampleSetMatch = path.match(/^\/api\/admin\/sample-sets\/([^/]+)$/);
    const matchedSetId = sampleSetMatch && decodeURIComponent(sampleSetMatch[1]);
    if (matchedSetId && route.request().method() === 'PUT') {
      const index = sampleSets.findIndex(row => row.id === matchedSetId);
      const row = { ...(sampleSets[index] ?? { id: matchedSetId, account_id: accountId }), ...route.request().postDataJSON(), updated_at: new Date().toISOString() };
      if (index >= 0) sampleSets[index] = row; else sampleSets.push(row);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(row) });
    }
    if (matchedSetId && route.request().method() === 'DELETE') {
      const index = sampleSets.findIndex(row => row.id === matchedSetId);
      if (index >= 0) sampleSets.splice(index, 1);
      for (let sampleIndex = samples.length - 1; sampleIndex >= 0; sampleIndex -= 1) {
        if (samples[sampleIndex].set_id === matchedSetId) samples.splice(sampleIndex, 1);
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    }
    const sampleMatch = path.match(/^\/api\/admin\/samples\/([^/]+)$/);
    if (sampleMatch && route.request().method() === 'PUT') {
      const index = samples.findIndex(row => row.id === sampleMatch[1]);
      const row = { ...(samples[index] ?? { id: sampleMatch[1], account_id: accountId }), ...route.request().postDataJSON(), updated_at: new Date().toISOString() };
      if (index >= 0) samples[index] = row; else samples.push(row);
      const entry = compassEntries.find(entry => entry.id === row.compass_entry_id);
      if (entry) Object.assign(entry, { sample_state: row.status === 'requested' ? 'requested' : ['received', 'untasted'].includes(row.status) ? 'received' : 'tasted', sample_set_id: row.set_id, updated_at: row.updated_at });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(row) });
    }
    if (sampleMatch && route.request().method() === 'DELETE') {
      const index = samples.findIndex(row => row.id === sampleMatch[1]);
      if (index >= 0) samples.splice(index, 1);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) });
    }
    const publicSampleMatch = path.match(/^\/api\/samples\/([^/]+)$/);
    if (publicSampleMatch && route.request().method() === 'GET') {
      const sample = samples.find(row => row.id === publicSampleMatch[1]);
      return route.fulfill({ status: sample ? 200 : 404, contentType: 'application/json', body: JSON.stringify(sample ?? { error: 'Sample not found' }) });
    }
    const tastingMatch = path.match(/^\/api\/samples\/([^/]+)\/tastings$/);
    if (tastingMatch && route.request().method() === 'POST') {
      const input = route.request().postDataJSON() as Record<string, any>;
      const tasting = { id: input.id ?? crypto.randomUUID(), sample_id: tastingMatch[1], ...input, created_at: new Date().toISOString() };
      const sample = samples.find(row => row.id === tastingMatch[1]);
      if (sample) {
        if (!(sample.tastings ?? []).some((row: { id: string }) => row.id === tasting.id)) sample.tastings = [...(sample.tastings ?? []), tasting];
        sample.status = 'tasted';
        const entry = compassEntries.find(entry => entry.id === sample.compass_entry_id);
        if (entry) Object.assign(entry, { sample_state: 'tasted', sample_set_id: sample.set_id });
      }
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(tasting) });
    }
    const vendorProfileMatch = path.match(/^\/api\/curate\/vendors\/([^/]+)\/profile$/);
    if (vendorProfileMatch && route.request().method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ vendor_id: vendorProfileMatch[1], vendor_code: null, contact_people: [], addresses: [], contacts: [] }) });
    // Chinese name suggestions (never typed) and the shelf promotion.
    if (requestKey === 'POST /api/generate-chinese-name') {
      if (options?.chineseNameFails) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'AI provider unavailable', code: 'provider_unavailable' }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ chineseName: options?.chineseName === undefined ? '孟库古树茶' : options.chineseName, confident: true }) });
    }
    // What the page writes when an agent's find is picked, a to-do is added or
    // ticked, a recording is filed, Drive is saved, and an order is marked sent.
    if (requestKey === 'POST /api/curate/suggestions/pick') {
      const input = (route.request().postDataJSON() ?? {}) as { pick?: string[]; drop?: string[]; as?: string };
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ committed: true, in_curate: (input.pick ?? []).map((id) => ({ suggestion_id: id, tea_id: `tea-from-${id}`, name: id })), dropped: (input.drop ?? []).length, skipped: [], as: input.as ?? 'sample' }) });
    }
    if (requestKey === 'POST /api/curate/todos') {
      const input = (route.request().postDataJSON() ?? {}) as { text?: string };
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ added: true, todo_id: `todo-created-${counts.get(requestKey)}`, text: input.text ?? '' }) });
    }
    if (/^\/api\/curate\/todos\/[^/]+\/done$/.test(path) && route.request().method() === 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ done: true }) });
    if (/^\/api\/curate\/todos\/[^/]+\/undo$/.test(path) && route.request().method() === 'POST') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ done: false }) });
    if (requestKey === 'POST /api/curate/said/file') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ parts: options?.saidParts ?? [] }) });
    if (requestKey === 'POST /api/curate/capture-photo' || requestKey === 'POST /api/upload-image') { uploads += 1; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: `https://img.test/upload-${uploads}.jpg` }) }); }
    if (requestKey === 'POST /api/curate/drive/save') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ copied: 2, teas: 1 }) });
    if (requestKey === 'POST /api/purchase-orders') {
      const input = route.request().postDataJSON() as Record<string, any>;
      let items: any[] = [];
      try { items = JSON.parse(input.items_json ?? '[]'); } catch { items = []; }
      // The first order the page records is 'po-created'; a second is 'po-created-2', so two orders are two rows.
      const id = purchaseOrders.some((po) => po.id === 'po-created') ? `po-created-${purchaseOrders.length + 1}` : 'po-created';
      const at = new Date().toISOString();
      purchaseOrders.push({ ...input, id, items, created_at: at, updated_at: at });
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id }) });
    }
    if (requestKey === 'GET /api/purchase-orders') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([...purchaseOrders].map(shopRow).sort((a, b) => b.created_at.localeCompare(a.created_at))) });
    }
    // An order the shop does not hold is a 404, not a quiet success (the real worker, 2026-10-09).
    if (/^\/api\/purchase-orders\/[^/]+$/.test(path) && route.request().method() === 'PUT') {
      const found = purchaseOrders.find((po) => po.id === path.split('/').pop());
      const held = !!found;
      if (found) { const body = (route.request().postDataJSON() ?? {}) as Record<string, any>; for (const k of ['status', 'notes', 'message_text']) if (k in body) found[k] = body[k]; found.updated_at = new Date().toISOString(); }
      return held
        ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) })
        : route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Purchase order not found' }) });
    }
    // A receipt proposal is idempotent by its key: the same key answers the same row (200), a new one makes it (201).
    const proposalMatch = path.match(/^\/api\/compass\/entries\/([^/]+)\/receipt-proposals$/);
    if (proposalMatch && route.request().method() === 'POST') {
      const input = route.request().postDataJSON() as Record<string, any>;
      const existing = receiptProposals.find((row) => row.idempotency_key === input.idempotency_key);
      if (existing) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(existing) });
      const row = {
        id: `proposal-${proposalMatch[1]}`, account_id: accountId, compass_entry_id: proposalMatch[1], import_id: null, import_item_id: null,
        product_id: null, batch_id: null, product_type: null, status: 'pending', ledger_id: null,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(), proposed_by_user_id: 'test-admin-uid', ...input,
      };
      receiptProposals.push(row);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(row) });
    }
    // The shop does not know a tea's cost at promotion: it writes NULL and leaves a
    // receipt, accepted against an order line, to say what was paid. First promotion
    // answers 201, a repeat answers 200 with alreadyPromoted.
    const promoteMatch = path.match(/^\/api\/compass\/entries\/([^/]+)\/promote$/);
    if (promoteMatch && route.request().method() === 'POST') {
      const entry = compassEntries.find((candidate) => candidate.id === promoteMatch[1]);
      const already = createdProducts.find((row) => row.source_compass_entry_id === promoteMatch[1]);
      if (already) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: already.id, product: already, alreadyPromoted: true }) });
      const product = {
        id: `product-${promoteMatch[1]}`, account_id: accountId, source_compass_entry_id: promoteMatch[1], given_name: entry?.name ?? '', status: 'Draft', is_public: 0,
        stock_grams: 0, cost_amount: null, cost_currency: null, cost_currency_source: null, quantity_purchased: null, shipping_rate_per_kg: null, markup_multiplier: null,
      };
      createdProducts.push(product);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: product.id, product, alreadyPromoted: false }) });
    }
    // Accepting a receipt proposal when the tea arrives. Like the shop, the cost
    // comes from the order line the receipt's key names, and from nowhere else.
    const acceptMatch = path.match(/^\/api\/curate\/receipt-proposals\/([^/]+)\/accept$/);
    if (acceptMatch && route.request().method() === 'POST') {
      const proposal = receiptProposals.find((row) => row.id === acceptMatch[1]);
      if (proposal?.status === 'accepted') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ proposal, product_id: proposal.product_id, ledger_id: proposal.ledger_id, alreadyAccepted: true }) });
      const entryId = proposal?.compass_entry_id ?? options?.pendingReceipts?.map((row) => row as Record<string, any>).find((row) => row.id === acceptMatch[1])?.compass_entry_id ?? null;
      const key = String(proposal?.idempotency_key ?? '');
      const keyMatch = key.match(/^order:(.+):([^:]+)$/);
      const line = keyMatch ? purchaseOrders.find((po) => po.id === keyMatch[1])?.items.find((item: any) => item.compass_entry_id === keyMatch[2]) : undefined;
      const productId = `product-${entryId ?? acceptMatch[1]}`;
      if (!createdProducts.some((row) => row.id === productId)) {
        createdProducts.push({
          id: productId, account_id: accountId, source_compass_entry_id: entryId, given_name: proposal?.product_name ?? '', status: 'Draft', is_public: 0,
          stock_grams: proposal?.quantity ?? 0, quantity_purchased: line ? proposal?.quantity ?? null : null,
          cost_amount: line ? Number(line.line_total) : null, cost_currency: line ? line.currency : null, cost_currency_source: null, shipping_rate_per_kg: null, markup_multiplier: null,
        });
      }
      const accepted = proposal ?? { id: acceptMatch[1] };
      Object.assign(accepted, { status: 'accepted', product_id: productId, ledger_id: `ledger-${acceptMatch[1]}` });
      acceptedStatic.add(acceptMatch[1]);
      const entry = compassEntries.find((candidate) => candidate.id === entryId);
      if (entry) Object.assign(entry, { status: 'in_stock', draft_product_id: productId });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ proposal: accepted, product_id: productId, ledger_id: accepted.ledger_id, alreadyAccepted: false }) });
    }
    // Receipts waiting for their tea: each one carries the tea's name and vendor, joined from the entry.
    if (requestKey === 'GET /api/curate/receipt-proposals') {
      const includeClosed = new URL(route.request().url()).searchParams.get('include_closed') === '1';
      const waiting = receiptProposals.filter((row) => includeClosed || row.status === 'pending').map((row) => {
        const entry = compassEntries.find((candidate) => candidate.id === row.compass_entry_id);
        return { id: row.id, compass_entry_id: row.compass_entry_id, product_id: row.product_id, product_name: row.product_name, purpose: row.purpose, quantity: row.quantity, unit: row.unit, acquisition_kind: row.acquisition_kind, created_at: row.created_at, status: row.status, idempotency_key: row.idempotency_key, ledger_id: row.ledger_id, tea_name: entry?.name ?? row.product_name, vendor_name: entry?.vendor_name ?? null };
      });
      const staticRows = ((options?.pendingReceipts ?? []) as Array<Record<string, any>>).map(row => ({ ...row, status: acceptedStatic.has(row.id) ? 'accepted' : row.status ?? 'pending' })).filter(row => includeClosed || row.status === 'pending');
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ pending: [...staticRows, ...waiting] }) });
    }
    // The physical sample portions Curate holds for a tea, as GET /api/curate/holdings
    // sends them (worker/src/curateHoldings.ts): the tea's entry plus its portions, and a
    // portion that was never weighed arrives with grams null.
    if (requestKey === 'GET /api/curate/holdings') {
      const teaId = new URL(route.request().url()).searchParams.get('tea_id');
      const holdings = (options?.sampleHoldings ?? []).filter((h) => !teaId || h.entryId === teaId).map((h) => {
        const entry = compassEntries.find((candidate) => candidate.id === h.entryId) ?? { id: h.entryId };
        const samples = h.portions.map((p, i) => ({ id: p.id, name: p.name ?? `Portion ${i + 1}`, grams: p.grams, grams_known: p.grams == null ? 0 : 1, status: p.status ?? 'received', set_id: 'set-1', compass_entry_id: h.entryId }));
        return { entry, stock_grams: 0, sample_grams: samples.length && samples.every((x) => x.grams !== null) ? samples.reduce((sum, x) => sum + Number(x.grams), 0) : null, samples };
      });
      return fulfillHoldings(route, holdings);
    }
    // Curate's correction door: a preview answers with a confirmation token, the confirm with success.
    // The bodies are recorded by the tests' own request listener; this only answers.
    if (requestKey === 'POST /api/curate/correct') {
      const body = route.request().postDataJSON() as { command?: Record<string, any>; confirm?: string };
      if (!body.confirm) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ confirmation_token: `token-${body.command?.id}`, action: `sample:${body.command?.action}`, changes: [] }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, mutation_id: 'mutation-1' }) });
    }
    if (/^\/api\/products\/[^/]+\/events$/.test(path) && route.request().method() === 'GET') return route.fulfill({ json: { events: [] } });
    if (requestKey === 'GET /api/inventory/receipts') {
      const includeClosed = new URL(route.request().url()).searchParams.get('include_closed') === '1';
      const receipts = options?.inventoryReceipts ?? [];
      return route.fulfill({ json: includeClosed ? receipts : receipts.filter(receipt => !['received', 'cancelled'].includes(receipt.state)) });
    }
    const responses: Record<string, unknown> = {
      'GET /api/curate/attachments': [], 'GET /api/curate/history': { history: [] },
      'GET /api/auth/me': viewer,
      'POST /api/auth/refresh': { token },
      'GET /api/accounts/me': { memberships: viewerMemberships, active_account_id: 'acct-bali' },
      'GET /api/accounts/acct-bali': { id: 'acct-bali', name: 'Teajia Bali', slug: 'teajia-bali', default_currency: 'USD' },
      'GET /api/accounts/acct-empty': { id: 'acct-empty', name: 'Empty Test Account', slug: 'empty-test', default_currency: 'USD' },
      'GET /api/products': options?.products ?? [], 'GET /api/rates': options?.rates ?? [{ currency: 'USD', rate_to_usd: 1, last_updated: new Date().toISOString() }],
      'GET /api/batches': [],
      'GET /api/collections': { collections: [] }, 'GET /api/sales/grants': [],
      'GET /api/accounts/acct-bali/access': { members: [], invitations: [] },
      'GET /api/inventory/summaries': { summaries: [] },
      // A photo read for a label: nothing on it to fill in.
      'POST /api/extract-from-image': {},
      // Confirming an order records the purchase order.
      'GET /api/logistics': { orders: [], shipments: [], services: [], addresses: [] },
      'GET /api/products/public': [], 'GET /api/user/favorites': { favorites: [] },
      'PUT /api/user/favorites': { ok: true },
      'GET /api/tasting-journal': { entries: [] }, 'GET /api/tea-discovery': { profile: null },
      'POST /api/tasting-journal/sync': { syncedIds: [] },
      'GET /api/notes': { notes: [] }, 'POST /api/notes/sync': { syncedIds: [] },
      'POST /api/incidents': { ok: true },
      'GET /api/platform/incidents': { incidents: [] },
      'GET /api/customers': [{ id: 'vendor-chen', name: 'Chen Family', tags: ['vendor'] }],
      'GET /api/compass/incoming': { shares: [] },
      'GET /api/vendors': [], 'GET /api/sources': [], 'GET /api/admin/events': [],
      'GET /api/curate/journeys': { journeys: scopedContext?.journeys ?? (options?.contextEmpty ? [] : [{ id: 'journey-taiwan', account_id: 'acct-bali', name: 'Taiwan', season: 'Spring', year: 2026 }]) },
      'GET /api/curate/visits': { visits: scopedContext?.visits ?? (options?.contextEmpty ? [] : [{ id: 'visit-chen', account_id: 'acct-bali', journey_id: 'journey-taiwan', vendor_id: 'vendor-chen', vendor_name: 'Chen Family', place: 'Taipei' }]) },
      'GET /api/curate/imports': { imports: options?.imports ?? [] },
      'GET /api/curate/receipt-proposals': [],
      // Stock's Samples and On the way read what is coming.
      'GET /api/purchase-orders/tracking': { rows: [] }, 'GET /api/on-the-way/arrived': { arrived: [] },
      // Curate v2's Today preserves its agent, to-do and Drive fixtures.
      'GET /api/curate/suggestions': { waiting: options?.agentSuggestions ?? [] },
      'GET /api/curate/todos': { todos: options?.todos ?? [] },
      'GET /api/curate/drive': options?.drive ?? { connected: false },
      'POST /api/curate/journeys': { id: 'journey-created', account_id: 'acct-bali', name: 'Yunnan', season: 'Autumn', year: 2026 },
      'PUT /api/curate/journeys/journey-created': { id: 'journey-created', account_id: 'acct-bali', name: 'Yunnan edited', season: 'Autumn', year: 2026 },
      'DELETE /api/curate/journeys/journey-created': { success: true },
      'POST /api/curate/visits': { id: 'visit-created', account_id: 'acct-bali', journey_id: 'journey-created', vendor_id: 'vendor-chen', vendor_name: 'Chen Family', place: 'Kunming' },
      'PUT /api/curate/visits/visit-created': { id: 'visit-created', account_id: 'acct-bali', journey_id: 'journey-created', vendor_id: 'vendor-chen', vendor_name: 'Chen Family', place: 'Dali' },
      'DELETE /api/curate/visits/visit-created': { success: true },
    };
    // A seat page asks once whether the sit has a thank-you link; these fixtures have none.
    if (route.request().method() === 'POST' && /^\/api\/rsvp\/[^/]+\/after-sit$/.test(path)) return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
    if (!(requestKey in responses)) {
      const diagnostic = requestKey;
      unhandledByPage.get(page)?.push(diagnostic);
      console.error(`[compass-harness] unhandled ${diagnostic}`);
      return route.fulfill({ status: 501, contentType: 'application/json', body: JSON.stringify({ error: `Unhandled Compass test API route: ${path}` }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(responses[requestKey]) });
  });
}

/** The products the shop created while the page ran (a promotion, or an accepted receipt), as the shop would hold them. */
export function compassCreatedProducts(page: Page): HarnessProduct[] {
  return productsByPage.get(page) ?? [];
}

/** The shop forgets every purchase order it was told about: a later update to one answers 404. */
export function forgetCompassPurchaseOrders(page: Page) {
  purchaseOrdersByPage.get(page)?.splice(0);
}
/** From now on, requests matching this key (METHOD /path) answer 500: the next `times`, or every one. */
export function failCompassRequests(page: Page, match: RequestMatch, times = Infinity) {
  failuresByPage.get(page)?.push({ match, left: times });
}
/** Requests matching this key answer normally again. */
export function clearCompassFailures(page: Page) {
  failuresByPage.set(page, []);
}
/** Requests matching this key wait this long before they are answered. */
export function delayCompassRequests(page: Page, match: RequestMatch, ms: number) {
  delaysByPage.get(page)?.push({ match, ms });
}

/** Every PUT /api/customers/:id the page made, as sent. */
export function compassUpdatedCustomers(page: Page): Array<{ id: string; body: Record<string, any> }> {
  return updatedCustomersByPage.get(page) ?? [];
}

/** The bodies of every customer the page created through POST /api/customers. */
export function compassCreatedCustomers(page: Page): Array<Record<string, any>> {
  return createdCustomersByPage.get(page) ?? [];
}

export function compassRequestCount(page: Page, requestKey: string): number {
  return requestCounts.get(page)?.get(requestKey) ?? 0;
}

export async function expectNoUnhandledCompassApi(page: Page) {
  expect(unhandledByPage.get(page) ?? [], 'Compass test made unhandled API requests').toEqual([]);
}

/** Opens Curate's parts (`src/admin/dev/CurateParts.tsx`, development only) on Source. `form: 'classic'` opens the earlier Source form
 *  (`?form=classic`); without it the default 'flow' form opens. */
export async function openCompass(page: Page, form?: 'classic') {
  await page.goto(form ? `/admin/curate-parts?form=${form}` : '/admin/curate-parts', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('tab', { name: 'Source', exact: true })).toHaveAttribute('aria-selected', 'true', { timeout: 15_000 });
}
