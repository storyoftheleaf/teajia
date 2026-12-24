import type { ToolModule, ToolHandler } from './registry';
import { parseShortCode, teaShortCode } from '../../../src/lib/shortCodes';
import { teaPath, type TeaPathStepId, type TeaPurchaseStatus } from '../../../shared/needsYou/teaPath';
import { curateManagerAccess, str, TEA_VENDOR_CODE } from './curateIntake';
import { hasWisdomEntry } from '../wisdomEntryPrompt';
import { shelfPricesFor } from '../productPricing';
import { readStockSplit } from '../stockPlaces';

// One tea from the moment it comes in to the moment someone can buy it, in one
// read (Adrian, 2026-12-15: "I can know how to move through the process of
// assimilating it, picking it, stocking it, writing about it... to the very end
// point of it being on my shop and being purchasable"). The steps and their
// order are the Library's own rule (shared/needsYou/teaPath.ts), so the
// connector, Waiting and the Stock panel never disagree about what is next.
// Each step names the tool that does it and the screen Adrian opens for it.
// Nothing here writes.

type Row = Record<string, any>;

const ACTIVE = 'deleted_at IS NULL AND archived_at IS NULL AND merged_into_id IS NULL';

/** What does each step, for an agent and on the site. `{tea}` is the Curate id, `{product}` the Stock id. */
const HOW: Record<TeaPathStepId, { tools: string[]; screen: string; say: string }> = {
  arrival: { tools: ['curate_list_arrivals', 'curate_approve_arrival'], screen: '/admin/compass?tab=library&entry={tea}', say: 'Approve what arrived, line by line.' },
  taste: { tools: ['set_tasting'], screen: '/admin/compass?tab=library&entry={tea}', say: 'Taste it: score, words, a note.' },
  decide: { tools: ['curate_update_tea'], screen: '/admin/compass?tab=library&entry={tea}', say: 'Want it or reject it.' },
  stock: { tools: ['curate_update_tea (bought: received)', 'curate_promote_tea'], screen: '/admin/compass?tab=library&entry={tea}', say: 'Bring it into Stock: bought and here, or a private draft first.' },
  amount: { tools: ['count_stock', 'add_stock'], screen: '/admin/stock?panel={product}', say: 'Say how much is there and where it is kept.' },
  cost: { tools: ['update_tea_pricing'], screen: '/admin/stock?panel={product}', say: 'What it cost, in its currency, and how much that bought.' },
  writeup: { tools: ['update_tea_catalog', 'tea-story skill'], screen: '/admin/stock?panel={product}&part=story', say: 'Write it up: the lot facts and his words.' },
  priced: { tools: ['update_tea_pricing', 'set_tea_freight_service'], screen: '/admin/stock?panel={product}&part=price', say: 'A shop price: cost x3 plus boat freight, or his own price.' },
  photo: { tools: ['set_tea_image', 'add_tea_images'], screen: '/admin/stock?panel={product}&part=tea', say: 'The main photo: dry leaf in its bowl, then leaf, then cup.' },
  public: { tools: ['set_tea_visibility'], screen: '/admin/stock?panel={product}&part=listed', say: 'Put it on the shop.' },
  entry: { tools: ['/tea-wisdom'], screen: '/admin/stock?panel={product}', say: 'Its Tea Wisdom entry.' },
};

/** The five stops Adrian sees (Adrian, 2026-12-15: "can any steps be reduced
 *  or simplified"; the path page https://claude.ai/artifact/AMSyceE1rW8aDRebRLqvVw).
 *  Each of the Library's steps belongs to one. A tea starts wherever it is: a
 *  tea already bought, and teaware, never meet stop 2. */
const STOPS = ['Bring it in', 'Taste and pick', 'In your hands', 'Words and photos', 'On the shop'] as const;
const STOP_OF: Record<TeaPathStepId, number> = {
  taste: 2, decide: 2, arrival: 3, stock: 3, amount: 3, cost: 3, writeup: 4, photo: 4, entry: 4, priced: 5, public: 5,
};
const stopOf = (id: TeaPathStepId) => ({ stop: STOP_OF[id], stop_name: STOPS[STOP_OF[id] - 1] });

function purchaseStatusOf(status: string | null | undefined): TeaPurchaseStatus {
  if (status === 'in_stock') return 'received';
  if (status === 'incoming') return 'ordered';
  return 'none';
}

const fill = (path: string, teaId: string | null, productId: string | null) =>
  path.replace('{tea}', encodeURIComponent(teaId ?? '')).replace('{product}', encodeURIComponent(productId ?? ''));

async function findEntry(env: { DB: D1Database }, accountId: string, query: string): Promise<{ entry: Row | null; product: Row | null; candidates?: Row[] }> {
  const code = parseShortCode(query);
  if (code && code.tea != null) {
    const rows = await env.DB.prepare(
      `SELECT *, ${TEA_VENDOR_CODE} AS vendor_code FROM tea_compass_entries WHERE account_id = ? AND ${ACTIVE} AND vendor_tea_number = ?`
    ).bind(accountId, code.tea).all<Row>();
    const entry = (rows.results ?? []).find(row => String(row.vendor_code ?? '').toUpperCase() === code.vendor
      && ((code.kind ?? 'T') === 'O') === (row.category === 'teaware')) ?? null;
    return { entry, product: null };
  }
  const byId = await env.DB.prepare(`SELECT *, ${TEA_VENDOR_CODE} AS vendor_code FROM tea_compass_entries WHERE account_id = ? AND id = ?`)
    .bind(accountId, query).first<Row>();
  if (byId) return { entry: byId, product: null };
  const product = await env.DB.prepare('SELECT * FROM products WHERE account_id = ? AND id = ?').bind(accountId, query).first<Row>();
  if (product) return { entry: null, product };
  // A name: one matching word is a candidate (Adrian, 2026-12-04), Library first, then Stock.
  const words = query.toLowerCase().split(/\s+/).filter(word => word.length > 2).slice(0, 8); // D1 binds 100 values a statement: 8 words x 3 + 1
  if (!words.length) return { entry: null, product: null };
  const like = words.map(() => `(LOWER(COALESCE(name,'')) LIKE ? OR LOWER(COALESCE(shop_name,'')) LIKE ? OR LOWER(COALESCE(chinese_name,'')) LIKE ?)`).join(' OR ');
  const entries = (await env.DB.prepare(
    `SELECT *, ${TEA_VENDOR_CODE} AS vendor_code FROM tea_compass_entries WHERE account_id = ? AND ${ACTIVE} AND (${like}) ORDER BY updated_at DESC LIMIT 20`
  ).bind(accountId, ...words.flatMap(word => [`%${word}%`, `%${word}%`, `%${word}%`])).all<Row>()).results ?? [];
  const productLike = words.map(() => `(LOWER(COALESCE(product_name,'')) LIKE ? OR LOWER(COALESCE(given_name,'')) LIKE ? OR LOWER(COALESCE(chinese_name,'')) LIKE ?)`).join(' OR ');
  const products = (await env.DB.prepare(
    `SELECT * FROM products WHERE account_id = ? AND status != 'Archived' AND (${productLike}) ORDER BY updated_at DESC LIMIT 20`
  ).bind(accountId, ...words.flatMap(word => [`%${word}%`, `%${word}%`, `%${word}%`])).all<Row>()).results ?? [];
  const score = (names: unknown[]) => words.filter(word => names.some(name => String(name ?? '').toLowerCase().includes(word))).length;
  const ranked = [
    ...entries.map(row => ({ kind: 'tea' as const, row, score: score([row.name, row.shop_name, row.chinese_name]) })),
    ...products.filter(row => !entries.some(entry => entry.draft_product_id === row.id || row.source_compass_entry_id === entry.id))
      .map(row => ({ kind: 'product' as const, row, score: score([row.product_name, row.given_name, row.chinese_name]) })),
  ].sort((a, b) => b.score - a.score);
  if (!ranked.length) return { entry: null, product: null };
  const best = ranked[0];
  const others = ranked.slice(1, 6).filter(item => item.score === best.score)
    .map(item => ({ id: item.row.id, name: item.kind === 'tea' ? item.row.shop_name || item.row.name : item.row.given_name || item.row.product_name, kind: item.kind }));
  return best.kind === 'tea' ? { entry: best.row, product: null, candidates: others } : { entry: null, product: best.row, candidates: others };
}

const handler: ToolHandler = async (env, auth, args) => {
  const query = str(args?.tea, 200);
  if (!query) throw new Error('tea is required: a code such as V1T12, a Curate or Stock id, or the tea\'s name');
  if (!await curateManagerAccess(env, auth)) return { error: 'curate_management_required' };
  const found = await findEntry(env, auth.accountId, query);
  let { entry, product } = found;
  if (!entry && !product) return { error: 'not_found', note: 'No tea matches. Try its code (V1T12), a word of its name or its Chinese name.' };

  if (entry && !product) {
    const rows = (await env.DB.prepare('SELECT * FROM products WHERE account_id = ? AND (id = ? OR source_compass_entry_id = ?)')
      .bind(auth.accountId, entry.draft_product_id ?? null, entry.id).all<Row>()).results ?? [];
    product = rows.find(row => row.source_compass_entry_id === entry!.id && row.inventory_purpose !== 'sample')
      ?? rows.find(row => row.id === entry!.draft_product_id) ?? rows[0] ?? null;
  }
  if (product && !entry) {
    entry = await env.DB.prepare(`SELECT *, ${TEA_VENDOR_CODE} AS vendor_code FROM tea_compass_entries WHERE account_id = ? AND ${ACTIVE} AND (id = ? OR draft_product_id = ?) LIMIT 1`)
      .bind(auth.accountId, product.source_compass_entry_id ?? null, product.id).first<Row>();
  }

  const productId = product?.id ?? null;
  const vendorId = entry?.linked_customer_id || entry?.vendor_id || product?.vendor_id || null;
  const [arrival, vendor, prices, places, freight] = await Promise.all([
    entry ? env.DB.prepare("SELECT id FROM curate_receipt_proposals WHERE account_id = ? AND compass_entry_id = ? AND status = 'pending' LIMIT 1")
      .bind(auth.accountId, entry.id).first<Row>() : Promise.resolve(null),
    vendorId ? env.DB.prepare(`SELECT c.id, c.name, c.chinese_name, c.city,
        COALESCE((SELECT NULLIF(TRIM(vp.vendor_code), '') FROM curate_vendor_profiles vp WHERE vp.vendor_id = c.id AND vp.account_id = c.account_id),
                 (SELECT sc.code FROM curate_vendor_short_codes sc WHERE sc.vendor_id = c.id AND sc.account_id = c.account_id)) AS code
        FROM customers c WHERE c.id = ? AND c.account_id = ?`).bind(vendorId, auth.accountId).first<Row>() : Promise.resolve(null),
    productId ? shelfPricesFor(env, auth.accountId, [productId]) : Promise.resolve(new Map<string, number | null>()),
    product ? readStockSplit(env.DB, auth.accountId, product.id, Number((product.type === 'Teaware' ? product.quantity_units : product.stock_grams) ?? 0)) : Promise.resolve(null),
    product ? env.DB.prepare(`SELECT ls.name FROM logistics_services ls WHERE ls.account_id = ? AND ls.id = COALESCE(?, (SELECT default_freight_service_id FROM accounts WHERE id = ?))`)
      .bind(auth.accountId, product.freight_service_id ?? null, auth.accountId).first<Row>() : Promise.resolve(null),
  ]);
  const price = productId ? prices.get(productId) ?? null : null;

  let tasting: object | null = null;
  try { tasting = entry?.tasting ? JSON.parse(entry.tasting) : null; } catch { tasting = null; }
  const teaware = (entry?.category ?? (product?.type === 'Teaware' ? 'teaware' : 'tea')) === 'teaware';
  const path = teaPath({
    entry: entry
      ? { category: entry.category, status: entry.status, decision: entry.decision, sampleState: entry.sample_state, tasting }
      // A tea that came straight into Stock was chosen by being bought.
      : { category: teaware ? 'teaware' : 'tea', decision: 'selected', status: 'in_stock', sampleState: null, tasting: null },
    purchaseStatus: entry ? purchaseStatusOf(entry.status) : 'received',
    arrivalWaiting: !!arrival,
    stock: product ? {
      costAmount: product.cost_amount == null ? null : Number(product.cost_amount),
      stockGrams: Number(product.stock_grams) || 0,
      stockVerifiedAt: product.stock_verified_at ?? null,
      quantityUnits: product.quantity_units == null ? null : Number(product.quantity_units),
      description: product.description ?? null,
      status: product.status ?? null,
      pricePerGramUSD: price,
      imageUrl: product.image_url ?? null,
      isPublic: product.is_public == null ? true : !!product.is_public,
      shownInShop: product.shown_in_shop == null ? true : !!product.shown_in_shop,
      quantityPurchased: product.quantity_purchased == null ? null : Number(product.quantity_purchased),
      type: product.type ?? null,
      inventoryPurpose: product.inventory_purpose ?? null,
      isSample: !!product.is_sample,
      isPersonal: !!product.is_personal,
    } : null,
    wisdomEntry: productId && !teaware ? hasWisdomEntry(productId) : undefined,
  });
  // Without an entry the tasting steps are not asked of a tea already bought.
  const steps = (entry ? path.steps : path.steps.filter(step => step.id !== 'taste' && step.id !== 'decide'));
  const next = path.passed ? null : steps.find(step => !step.done) ?? null;
  const teaId = entry?.id ?? null;
  const code = entry ? teaShortCode(entry.vendor_code, entry.vendor_tea_number == null ? null : Number(entry.vendor_tea_number), entry.category) : null;
  const before: string[] = [];
  if (!vendor) before.push(teaId
    ? `Whose tea is it: send the faces, https://www.teajia.com/admin/compass?tab=library&entry=${encodeURIComponent(teaId)}&whose=1`
    : 'Whose tea is it: set the vendor with curate_set_product_vendor.');

  return {
    tea: {
      code,
      curate_tea_id: teaId,
      product_id: productId,
      // Three names, nothing more (Adrian, 2026-12-15): the name, the name he
      // gives it, and the Chinese name.
      name: product?.product_name ?? entry?.name ?? null,
      given_name: product?.given_name ?? entry?.shop_name ?? entry?.given_name ?? null,
      chinese_name: product?.chinese_name ?? entry?.chinese_name ?? null,
      type: product?.type ?? entry?.type ?? null,
      year: product?.year ?? entry?.year ?? null,
      vendor: vendor ? { id: vendor.id, code: vendor.code ?? null, name: vendor.name, chinese_name: vendor.chinese_name ?? null, city: vendor.city ?? null } : null,
    },
    ...(found.candidates?.length ? { also_matched: found.candidates } : {}),
    stock: product ? {
      amount: teaware ? Number(product.quantity_units ?? 0) : Number(product.stock_grams ?? 0),
      unit: teaware ? 'pieces' : 'g',
      places: (places?.places ?? []).filter(row => row.amount > 0).map(row => ({ name: row.name, amount: row.amount })),
      not_placed: places?.not_placed ?? 0,
      cost: product.cost_amount == null ? null : { amount: Number(product.cost_amount), currency: product.cost_currency ?? null, for: product.quantity_purchased == null ? null : Number(product.quantity_purchased) },
      freight: freight?.name ?? null,
      shop_price_per_gram_usd: teaware ? null : price,
      shop_price_usd: teaware ? price : null,
      price_is_his_own: product.fixed_retail_price_usd != null,
      photos: (product.image_url ? 1 : 0) + (() => { try { return (JSON.parse(product.additional_images ?? '[]') as unknown[]).length; } catch { return 0; } })(),
      on_the_shop: steps.find(step => step.id === 'public')?.done ?? false,
      shop_page: product.slug || product.id ? `https://www.teajia.com/shop/product/${encodeURIComponent(product.slug || product.id)}` : null,
    } : null,
    stops: STOPS.map((name, i) => {
      const mine = steps.filter(step => STOP_OF[step.id] === i + 1);
      const done = i === 0 ? !!vendor : mine.every(step => step.done);
      return { stop: i + 1, name, done, skipped: i > 0 && !mine.length };
    }),
    steps: steps.map(step => ({
      ...stopOf(step.id),
      step: step.id,
      done: step.done,
      label: step.done ? step.doneLabel : step.todoLabel,
      ...(step.done ? {} : { how: HOW[step.id].say, tools: HOW[step.id].tools, open: `https://www.teajia.com${fill(HOW[step.id].screen, teaId, productId)}` }),
    })),
    before_anything: before,
    next: path.passed
      ? { said: 'Rejected. Nothing more to do unless he changes his mind.' }
      : next
        ? { ...stopOf(next.id), step: next.id, said: HOW[next.id].say, tools: HOW[next.id].tools, open: `https://www.teajia.com${fill(HOW[next.id].screen, teaId, productId)}` }
        : { said: path.private ? 'All the way through: a private tea, never written up, priced or put on the shop.' : 'All the way through: on the shop and buyable.' },
    rules: 'Every write previews first; confirm only after Adrian says yes to the read-back. Freight is the boat rate unless he quotes air. Repeat back the code, total and place for any stock number he gives.',
  };
};

export const teaPathTools: ToolModule = {
  area: 'One tea, intake to sale',
  defs: [{
    name: 'tea_path',
    scope: 'inventory:read',
    description: 'Where one tea stands on its way from intake to buyable, and what to do next. Give a code (V1T12), a Curate or Stock id, or a word of its name. Returns the three names, vendor with V code, stock by place, cost, freight, shop price, the five stops Adrian knows (Bring it in, Taste and pick, In your hands, Words and photos, On the shop; a bought tea or teaware skips Taste and pick) and every step inside them done or still to do (arrival, taste, want it, in Stock, amount, cost, write-up, priced, photo, on the shop, Tea Wisdom entry), and for each step to do the tool that does it and the screen link for Adrian. A private tea stops at its cost: it has no write-up, price, photo, shop or entry step. Start here whenever Adrian names a tea and asks what it needs, or after any write to check what is left. Reads only.',
    inputSchema: { type: 'object', properties: { tea: { type: 'string', description: 'V1T12, a Curate or Stock id, or the tea\'s name.' } }, required: ['tea'], additionalProperties: false },
  }],
  handlers: { tea_path: handler },
};
