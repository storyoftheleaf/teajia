// People who sell their own teas through Teajia.
//
// A seller is a Tea Master account, so their teas are products like any other:
// they open on the shop's own tea page, can be tasted, kept and put in a Tea
// Chest, and they never touch another shop's stock, costs or invoices. What is
// different is where the order goes: to the checkout of the shop the seller
// already runs. Teajia takes no payment and holds no order.
//
// A seller joins on one private link. They give their shop's address, pick
// teas, say where they ship from, tell their story and agree the share. The
// owner then opens them. Until that moment nothing of theirs shows anywhere.
//
// Prices, sizes and what is on sale follow the seller's shop from then on. The
// words and photographs are read once, when a tea first arrives, and belong to
// whoever edits the page after that: a later read never writes over them. Only a
// tea with no place at all is still given the one its name says.

import { canonicalCurrency } from '../../../src/lib/currency';
import { inventoryTeaType, TEA_TYPES } from '../../../src/wisdom/vocabulary';
import { ID_LIST, idList } from '../idList';
import { nameProductColumns } from '../productDefaults';
import { productMirrorRows } from '../productMirror';
import { lookupRateToUsd } from '../productPricing';
import { encryptSecret, type SealEnv } from '../secretSeal';
import { CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL } from '../sessionHost';
import { formOf, kindOf, labelOf, nameOf, pieceKindOf, placeOf, setHealthAside, weighPacks, WILD, type ShelfKind } from './readTea';
import { createCart, isOwnCheckout, readShop, readTea, readTeas, SellerShopError, shopHost, type OutsidePack, type OutsideTea } from './shopify';

export interface SellerEnv extends SealEnv { DB: D1Database }
export type Fetcher = typeof fetch;

export interface SellerRow {
  account_id: string; link_token: string; shop_host: string | null; shop_name: string | null; checkout_host: string | null;
  currency: string | null; ships_to: string; ships_only_to: string | null; ships_from: string | null; shipping_policy_url: string | null; paused: number; left_out: string;
  rate_offered: number | null; rate_agreed: number | null; agreed_at: string | null;
  webhook_key: string; webhook_secret_encrypted: string | null; last_heard_at: string | null;
  last_synced_at: string | null; last_sync_error: string | null;
  slug: string; name: string; public_enabled: number; person_id: string | null;
}

const SELLER = `SELECT s.*, a.slug, a.name, a.public_enabled,
    (SELECT contributor_id FROM contributor_accounts WHERE account_id = s.account_id AND is_host = 1) AS person_id
  FROM sellers s JOIN accounts a ON a.id = s.account_id AND a.status = 'active'`;

export class SellerInputError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

/** One word before teajia.com, and the ones Teajia keeps for itself. */
const ADDRESS = /^[a-z0-9][a-z0-9-]{1,40}[a-z0-9]$/;
export const NOT_A_SELLER = new Set(['www', 'api', 'media', 'mail', 'app', 'admin', 'shop', 'mcp', 'cdn', 'static', 'staging', 'dev', 'test',
  'au', 'bali', 'blog', 'help', 'status', 'auth', 'login', 'pay', 'email', 'smtp', 'imap', 'ftp', 'teajia',
  'send', 'resend', 'mx', 'pop', 'webmail', 'autodiscover', 'autoconfig', 'links', 'click', 'track', 'ns1', 'ns2', 'docs', 'support', 'beta', 'preview', 'store', 'account', 'id', 'files', 'images', 'photos']);

const secretWord = () => [...crypto.getRandomValues(new Uint8Array(24))].map(byte => byte.toString(16).padStart(2, '0')).join('');
const listIn = <T = string>(json: string): T[] => { try { const list = JSON.parse(json); return Array.isArray(list) ? list : []; } catch { return []; } };
/** Where a seller's teas go from here: what their shop ships to, less anything the owner left out for now. Empty when nobody said. */
export function reachOf(seller: Pick<SellerRow, 'ships_to' | 'ships_only_to'>): string[] {
  const shop = listIn(seller.ships_to);
  const only = seller.ships_only_to === null ? null : listIn(seller.ships_only_to);
  const both = only?.filter(code => shop.includes(code));
  // A limit still holds when the shop's own list no longer meets it: its checkout has the last word.
  return !only ? shop : both!.length ? both! : only;
}
const slugOf = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'\u2019]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

export const sellerByLink = (db: D1Database, token: string) => db.prepare(`${SELLER} WHERE s.link_token = ?`).bind(token).first<SellerRow>();
export const sellerBySlug = (db: D1Database, slug: string) => db.prepare(`${SELLER} WHERE a.slug = ?`).bind(slug).first<SellerRow>();
export const sellerById = (db: D1Database, id: string) => db.prepare(`${SELLER} WHERE s.account_id = ?`).bind(id).first<SellerRow>();
export const listSellers = async (db: D1Database) => (await db.prepare(`${SELLER} ORDER BY a.name`).all<SellerRow>()).results;

/** Their own words before teajia.com. */
export const sellerWords = async (db: D1Database, accountId: string) =>
  (await db.prepare('SELECT word FROM seller_addresses WHERE account_id = ? ORDER BY rowid').bind(accountId).all<{ word: string }>()).results.map(row => row.word);

/** An account whose orders go to the seller's own shop, so Teajia's order form must not take one. */
export async function isSellerAccount(db: D1Database, accountId: string): Promise<boolean> {
  return Boolean(await db.prepare('SELECT 1 FROM sellers WHERE account_id = ?').bind(accountId).first());
}

export type SellerStage = 'invited' | 'choosing' | 'agreed' | 'open';
export const stageOf = (seller: SellerRow): SellerStage =>
  seller.public_enabled ? 'open' : seller.agreed_at ? 'agreed' : seller.shop_host ? 'choosing' : 'invited';

/** One seller as the owner sees them in Manage and through an assistant, with their private link. */
export const sellerSummary = (seller: SellerRow, appUrl: string | undefined) => ({
  seller: seller.slug, name: seller.name, stage: stageOf(seller), paused: seller.paused === 1, shop: seller.shop_host,
  share_percent: seller.rate_offered, share_agreed: seller.rate_agreed, ships_from: seller.ships_from,
  ships_only_to: seller.ships_only_to === null ? null : listIn(seller.ships_only_to),
  link: `${(appUrl || 'https://www.teajia.com').replace(/\/+$/, '')}/sell/${seller.link_token}`,
  last_read: seller.last_synced_at, trouble: seller.last_sync_error, sales_alerts_on: Boolean(seller.last_heard_at),
});

// ── Joining ──

/** A seller's own private shop and page, and the link they set both up on. Nothing is sent to them. */
export async function inviteSeller(env: SellerEnv, input: {
  name: string; rate: number | null; contributorId: string | null; stewardAccountId: string;
}): Promise<SellerRow> {
  const { DB: db } = env;
  if (input.contributorId && !await db.prepare('SELECT 1 FROM contributors WHERE id = ?').bind(input.contributorId).first()) {
    throw new SellerInputError('person_not_found', 'No page by that id.');
  }
  const stem = slugOf(input.name);
  if (!stem) throw new SellerInputError('name', 'Give the seller a name in letters.');
  const accountId = `acc_${crypto.randomUUID().replace(/-/g, '')}`;
  const [slug, contributorId] = await Promise.all([
    freeWord(db, 'SELECT slug AS word FROM accounts WHERE slug = ? OR (slug >= ? AND slug < ?)', stem),
    input.contributorId ?? freeWord(db, 'SELECT id AS word FROM contributors WHERE id = ? OR (id >= ? AND id < ?)', stem),
  ]);
  await db.batch([
    // Born private, like every shop.
    db.prepare(`INSERT INTO accounts (id, slug, name, kind, status, public_enabled, currency_default, trust_tier)
      VALUES (?, ?, ?, 'master', 'active', 0, 'USD', 'verified')`).bind(accountId, slug, input.name),
    ...(input.contributorId ? [] : [db.prepare(
      `INSERT INTO contributors (id, account_id, display_name, role, is_published) VALUES (?, ?, ?, 'Tea master', 0)`,
    ).bind(contributorId, input.stewardAccountId, input.name)]),
    db.prepare(`INSERT INTO contributor_accounts (contributor_id, account_id, public_role, is_host) VALUES (?, ?, 'Tea master', 1)`)
      .bind(contributorId, accountId),
    db.prepare('INSERT INTO sellers (account_id, link_token, webhook_key, rate_offered) VALUES (?, ?, ?, ?)')
      .bind(accountId, secretWord(), secretWord(), input.rate),
  ]);
  return (await sellerById(db, accountId))!;
}

async function freeWord(db: D1Database, sql: string, stem: string): Promise<string> {
  const { results } = await db.prepare(sql).bind(stem, `${stem}-`, `${stem}.`).all<{ word: string }>();
  const taken = new Set(results.map(row => row.word));
  if (!taken.has(stem)) return stem;
  for (let n = 2; ; n++) if (!taken.has(`${stem}-${n}`)) return `${stem}-${n}`;
}

/** Point a seller at the shop they run and bring its teas in, hidden. */
export async function connectShop(env: SellerEnv, seller: SellerRow, address: unknown, fetcher: Fetcher = fetch): Promise<void> {
  const host = shopHost(address);
  if (!host) throw new SellerInputError('shop_address', 'That is not a web address. It looks like yourshop.com.');
  if (seller.shop_host && seller.shop_host !== host) {
    const { teas } = (await env.DB.prepare('SELECT COUNT(*) AS teas FROM seller_teas WHERE account_id = ?').bind(seller.account_id).first<{ teas: number }>())!;
    if (teas) throw new SellerInputError('already_connected', 'Your teas already come from another address.');
  }
  if (await env.DB.prepare('SELECT 1 FROM sellers WHERE shop_host = ? AND account_id <> ?').bind(host, seller.account_id).first()) {
    throw new SellerInputError('taken', 'That shop is already connected.');
  }
  // Read before it is kept, so an address that answers nothing is never saved.
  const shop = await readShop(host, fetcher);
  await env.DB.batch([
    env.DB.prepare(`UPDATE sellers SET shop_host = ?, updated_at = datetime('now') WHERE account_id = ?`).bind(host, seller.account_id),
    ...(seller.shop_host ? [] : await nameAfterShop(env.DB, seller, shop.name)),
  ]);
}

/**
 * Read a shop whose address has just been given (`now`), or one that has not
 * come in a minute after it was. This runs once the answer has gone: a request
 * may add only so much to the shared allowance (allowanceGuard.mjs), and a
 * whole shelf is past it, so it goes in as the request's own last write.
 */
export async function fillShelf(env: SellerEnv, accountId: string, now = false, fetcher: Fetcher = fetch): Promise<void> {
  if (!now && !await env.DB.prepare(`UPDATE sellers SET updated_at = datetime('now') WHERE account_id = ? AND shop_host IS NOT NULL
      AND last_synced_at IS NULL AND updated_at < datetime('now', '-1 minute') RETURNING account_id`).bind(accountId).first()) return;
  await syncSeller(env, accountId, {}, Infinity, fetcher);
}

/**
 * A seller goes by their shop's name, spelt as they spell it, and so do their
 * two addresses here. The addresses are set once, before anyone has one to
 * keep; the name follows the shop at every read.
 */
async function nameAfterShop(db: D1Database, seller: SellerRow, shopName: string): Promise<D1PreparedStatement[]> {
  const stem = slugOf(shopName);
  const word = stem.replace(/-/g, '').slice(0, 42);
  const slug = !stem || stem === seller.slug || seller.public_enabled ? seller.slug : await freeWord(db, 'SELECT slug AS word FROM accounts WHERE slug = ? OR (slug >= ? AND slug < ?)', stem);
  return [
    db.prepare('UPDATE accounts SET name = ?, slug = ? WHERE id = ?').bind(shopName, slug, seller.account_id),
    // A word already in use is the owner's to settle.
    ...(ADDRESS.test(word) && !NOT_A_SELLER.has(word) ? [db.prepare(`INSERT INTO seller_addresses (word, account_id)
      SELECT ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM seller_addresses WHERE word = ?1 OR account_id = ?2)`).bind(word, seller.account_id)] : []),
  ];
}

// ── Reading the shop ──

/**
 * Pieces of the same tea at once, in whole grams. A shop does not say how many
 * it has, so this is one of each size on sale: enough to be on the shelf.
 */
const gramsOnSale = (packs: readonly OutsidePack[]) =>
  Math.round(packs.reduce((sum, pack) => sum + (pack.available && pack.grams ? pack.grams : 0), 0));

/** Tea is sold by weight, so a tea needs one. Teaware is a piece. */
const gapIn = (kind: string, packs: readonly OutsidePack[]) => kind === 'Teaware' || packs.some(pack => pack.grams !== null) ? null : 'weight';
/** Teaware is counted in pieces and tea in grams, as every product is. */
const stockIn = (kind: string, packs: readonly OutsidePack[]) => kind === 'Teaware' ? null : gramsOnSale(packs);
const piecesIn = (kind: string, packs: readonly OutsidePack[]) => kind === 'Teaware' ? packs.filter(pack => pack.available).length : null;

/** On the shelf when the seller picked it, the owner approved it and nothing is missing. The listing row follows, and so does the profile, but only while the store is open. */
// D1 refuses UPDATE ... FROM on a table this wide, so each looks its value up instead.
const SHOWN = `(SELECT t.picked * t.approved * (COALESCE(t.gap, '') <> 'weight') FROM seller_teas t WHERE t.product_id = products.id)`;
const NETWORK = `(SELECT p.shown_in_shop * a.public_enabled FROM products p JOIN accounts a ON a.id = p.account_id WHERE p.id = substr(tea_profiles.id, 6))`;
const settleShelf = (db: D1Database, accountId: string): D1PreparedStatement[] => [
  db.prepare(`UPDATE products SET shown_in_shop = ${SHOWN} WHERE account_id = ?1
    AND id IN (SELECT product_id FROM seller_teas WHERE account_id = ?1) AND shown_in_shop IS NOT ${SHOWN}`).bind(accountId),
  db.prepare(`UPDATE product_listings SET (shown_in_shop, stock_grams) = (SELECT p.shown_in_shop, p.stock_grams FROM products p WHERE p.id = product_listings.legacy_product_id)
    WHERE account_id = ?1 AND legacy_product_id IN (SELECT product_id FROM seller_teas WHERE account_id = ?1)
      AND (shown_in_shop, stock_grams) IS NOT (SELECT p.shown_in_shop, p.stock_grams FROM products p WHERE p.id = product_listings.legacy_product_id)`).bind(accountId),
  // A tea's profile is its product id after "prof_" (productMirror.ts).
  db.prepare(`UPDATE tea_profiles SET network_visible = ${NETWORK}
    WHERE id IN (SELECT 'prof_' || product_id FROM seller_teas WHERE account_id = ?1) AND network_visible IS NOT ${NETWORK}`).bind(accountId),
];

/** Many rows in one statement, since the shared allowance counts statements and a shop brings hundreds of rows. */
const AT_ONCE = 40;
function addRows(db: D1Database, table: string, rows: Array<Record<string, unknown>>, clash = ''): D1PreparedStatement[] {
  if (!rows.length) return [];
  const columns = Object.keys(rows[0]);
  const sql = `INSERT INTO ${table} (${columns.join(', ')}) SELECT ${columns.map((_, at) => `json_extract(value, '$[${at}]')`).join(', ')} FROM json_each(?) WHERE true ${clash}`;
  return Array.from({ length: Math.ceil(rows.length / AT_ONCE) }, (_, part) =>
    db.prepare(sql).bind(JSON.stringify(rows.slice(part * AT_ONCE, (part + 1) * AT_ONCE).map(row => columns.map(column => row[column] ?? null)))));
}

type Row = Record<string, unknown>;
interface KnownTea { outside_id: string; product_id: string; type: string; placed: number; shelved: number; gap: string | null; whole_grams: number | null; packs: string }

const packRow = (pack: OutsidePack) =>
  [pack.outsideId, pack.label, pack.grams, pack.priceAmount, pack.priceCurrency, pack.available ? 1 : 0] as const;

/**
 * Read a seller's shop and bring Teajia's side up to it. `kinds` names teas the
 * shop's own words did not. `room` is about how many rows this may write: what
 * does not fit is still different at the next reading, and goes in then: the
 * shop does not count as read until all of it fitted. `only` reads one tea, by
 * the shop's own id for it, and leaves what is known of the shop itself alone.
 */
export async function syncSeller(env: SellerEnv, accountId: string, kinds: Record<string, ShelfKind> = {}, room = Infinity, fetcher: Fetcher = fetch, only: string | null = null): Promise<void> {
  const { DB: db } = env;
  const seller = await sellerById(db, accountId);
  if (!seller?.shop_host) throw new SellerInputError('no_shop', 'This seller has not given a shop yet.');
  let shop, read;
  try {
    [shop, read] = await Promise.all([only ? null : readShop(seller.shop_host, fetcher), only ? readTea(seller.shop_host, only, fetcher) : readTeas(seller.shop_host, fetcher)]);
  } catch (error) {
    if (!only) await db.prepare(`UPDATE sellers SET last_sync_error = ?, updated_at = datetime('now') WHERE account_id = ?`)
      .bind(error instanceof SellerShopError ? error.message : 'The shop could not be read.', accountId).run();
    throw error;
  }

  const known = new Map((await db.prepare(
    `SELECT t.outside_id, t.product_id, p.type, t.gap, t.whole_grams, COALESCE(p.origin_region, p.origin_country, '') <> '' AS placed, COALESCE(p.teaware_category, '') <> '' AS shelved,
            (SELECT json_group_array(json_array(k.outside_id, k.label, k.grams, k.price_amount, k.price_currency, k.available))
               FROM (SELECT * FROM seller_packs WHERE product_id = t.product_id ORDER BY position) k) AS packs
       FROM seller_teas t JOIN products p ON p.id = t.product_id WHERE t.account_id = ?1 AND (?2 IS NULL OR t.outside_id = ?2)`,
  ).bind(accountId, only).all<KnownTea>()).results.map(row => [row.outside_id, row]));

  const leftOut: Array<{ id: string; name: string }> = [];
  const arrivals: Array<{ tea: OutsideTea; kind: ShelfKind; packs: OutsidePack[] }> = [];
  const changed: Array<{ id: string; gap: string | null; stock: number | null; pieces: number | null; packs: OutsidePack[] }> = [];
  const here = new Set<string>();
  const places: Record<string, { region: string | null; country: string }> = {};
  // What came in before its shelf was read, or was read as sheng from "ye sheng".
  const shelves: Record<string, { type?: string; piece?: string }> = {};
  let whole = true;
  const fits = (rows: number) => { const fit = room > 0; if (fit) room -= rows; else whole = false; return fit; };
  const packRows = (productId: string, packs: OutsidePack[]) => packs.map((pack, position) => {
    const [outside_id, label, grams, price_amount, price_currency, available] = packRow(pack);
    return { outside_id, label, grams, price_amount, price_currency, available, account_id: accountId, product_id: productId, position };
  });

  for (const tea of read.teas) {
    const before = known.get(tea.outsideId);
    const packs = weighPacks(tea.packs, tea.name, tea.description, before?.whole_grams ?? null)
      .map(pack => ({ ...pack, label: labelOf(pack.label) || (pack.grams ? `${pack.grams} g` : tea.packs.length === 1 ? 'One piece' : pack.label.trim()) }));
    if (!before) {
      const kind = kinds[tea.outsideId] ?? kindOf(tea);
      if (kind) { if (fits(20 + 3 * packs.length)) arrivals.push({ tea, kind, packs }); }
      else leftOut.push({ id: tea.outsideId, name: tea.name });
      continue;
    }
    here.add(tea.outsideId);
    const place = before.placed || before.type === 'Teaware' ? null : placeOf(tea.name);
    if (place && fits(3)) places[before.product_id] = place;
    const kind = before.type === inventoryTeaType('Sheng') && tea.name.search(WILD) >= 0 ? kindOf(tea) : null;
    const shelf = before.type === 'Teaware' ? before.shelved ? null : { piece: pieceKindOf(tea.name) }
      : kind && inventoryTeaType(kind) !== before.type ? { type: inventoryTeaType(kind) } : null;
    if (shelf && fits(3)) shelves[before.product_id] = shelf;
    const gap = gapIn(before.type, packs);
    // Read back through JSON, since the database writes $30 as 30.0.
    if (gap === before.gap && JSON.stringify(JSON.parse(before.packs)) === JSON.stringify(packs.map(packRow))) continue;
    if (fits(3 + packs.length)) changed.push({ id: before.product_id, gap, stock: stockIn(before.type, packs), pieces: piecesIn(before.type, packs), packs });
  }

  const wanted = arrivals.map(({ tea }) => slugOf(nameOf(tea.name).given ?? nameOf(tea.name).product) || 'tea');
  const theirs = (stem: string) => `${stem}-${seller.slug}`;
  const taken = new Set(arrivals.length ? (await db.prepare(`SELECT slug FROM products WHERE slug IN ${ID_LIST}`)
    .bind(idList(wanted.flatMap(stem => [stem, theirs(stem)]))).all<{ slug: string }>()).results.map(row => row.slug) : []);
  const rows = { products: [] as Row[], tea_profiles: [] as Row[], product_listings: [] as Row[], seller_teas: [] as Row[], seller_packs: [] as Row[] };
  arrivals.forEach(({ tea, kind, packs }, index) => {
    const productId = crypto.randomUUID();
    const name = nameOf(tea.name);
    const place = kind === 'Teaware' ? null : placeOf(tea.name);
    const stem = wanted[index];
    const slug = [stem, theirs(stem)].find(word => !taken.has(word)) ?? `${theirs(stem)}-${productId.slice(0, 8)}`;
    taken.add(slug);
    const row = nameProductColumns<Row>({
      id: productId, account_id: accountId, type: inventoryTeaType(kind), form: kind === 'Teaware' ? null : formOf(tea.name), given_name: name.given, product_name: name.product, year: name.year,
      origin_region: place?.region ?? null, origin_country: place?.country ?? null,
      teaware_category: kind === 'Teaware' ? pieceKindOf(tea.name) : null,
      description: setHealthAside(tea.description).words || null, image_url: null, additional_images: '[]', slug,
      // Credited to the person who found it. Their own source is theirs and is never read.
      sourced_by: seller.person_id,
      status: 'Active', is_public: 1, shown_in_shop: 0, stock_grams: stockIn(kind, packs) ?? 0, quantity_units: piecesIn(kind, packs), can_reorder: 1,
    });
    rows.products.push(row);
    if (kind !== 'Teaware') {
      const { profile, listing } = productMirrorRows(productId, accountId, row);
      rows.tea_profiles.push({ ...profile, network_visible: 0 });
      rows.product_listings.push(listing);
    }
    rows.seller_teas.push({
      product_id: productId, account_id: accountId, outside_id: tea.outsideId, gap: gapIn(kind, packs), original_name: tea.name, original_words: tea.description,
      photos_waiting: JSON.stringify(tea.images),
    });
    rows.seller_packs.push(...packRows(productId, packs));
  });

  // Only a whole read can say a tea is gone. It leaves the shelf; the page and
  // everyone's notes on it stay.
  const gone = read.complete ? [...known].filter(([outsideId, tea]) => !here.has(outsideId) && tea.gap !== 'gone' && fits(5)).map(([, tea]) => tea.product_id) : [];
  const renewed = changed.flatMap(({ id, packs }) => packRows(id, packs));
  const byId = JSON.stringify(Object.fromEntries(changed.map(({ id, stock, pieces, gap }) => [id, { stock, pieces, gap }])));
  const writes = [
    ...(Object.keys(rows) as Array<keyof typeof rows>).flatMap(table => addRows(db, table, rows[table])),
    ...(changed.length ? [
      // Each tea's own line, by its id: { "<id>": { stock, pieces, gap } }.
      db.prepare(`UPDATE products SET stock_grams = COALESCE(json_extract(?1, '$."' || id || '".stock'), 0), quantity_units = json_extract(?1, '$."' || id || '".pieces'), updated_at = datetime('now')
        WHERE account_id = ?2 AND id IN (SELECT key FROM json_each(?1))`).bind(byId, accountId),
      db.prepare(`UPDATE seller_teas SET gap = json_extract(?1, '$."' || product_id || '".gap')
        WHERE product_id IN (SELECT key FROM json_each(?1)) AND gap IS NOT json_extract(?1, '$."' || product_id || '".gap')`).bind(byId),
      db.prepare(`DELETE FROM seller_packs WHERE account_id = ? AND product_id IN ${ID_LIST} AND outside_id NOT IN ${ID_LIST}`)
        .bind(accountId, idList(changed.map(tea => tea.id)), idList(renewed.map(pack => pack.outside_id))),
      ...addRows(db, 'seller_packs', renewed, `ON CONFLICT (account_id, outside_id) DO UPDATE SET label = excluded.label, grams = excluded.grams, price_amount = excluded.price_amount,
        price_currency = excluded.price_currency, available = excluded.available, product_id = excluded.product_id, position = excluded.position
        WHERE (label, grams, price_amount, price_currency, available, product_id, position)
          IS NOT (excluded.label, excluded.grams, excluded.price_amount, excluded.price_currency, excluded.available, excluded.product_id, excluded.position)`),
    ] : []),
    ...(Object.keys(places).length ? [['products', ''], ['tea_profiles', 'prof_']].map(([table, mark]) =>
      db.prepare(`UPDATE ${table} SET origin_region = json_extract(?1, '$."' || substr(id, ?2) || '".region'), origin_country = json_extract(?1, '$."' || substr(id, ?2) || '".country')
        WHERE id IN (SELECT ?3 || key FROM json_each(?1)) AND COALESCE(origin_region, origin_country, '') = ''`).bind(JSON.stringify(places), mark.length + 1, mark)) : []),
    ...(Object.keys(shelves).length ? [
      db.prepare(`UPDATE products SET type = COALESCE(json_extract(?1, '$."' || id || '".type'), type), teaware_category = COALESCE(json_extract(?1, '$."' || id || '".piece'), teaware_category)
        WHERE id IN (SELECT key FROM json_each(?1))`).bind(JSON.stringify(shelves)),
      db.prepare(`UPDATE tea_profiles SET type = COALESCE(json_extract(?1, '$."' || substr(id, 6) || '".type'), type) WHERE id IN (SELECT 'prof_' || key FROM json_each(?1))`).bind(JSON.stringify(shelves)),
    ] : []),
    ...(gone.length ? [
      db.prepare(`UPDATE products SET stock_grams = 0, quantity_units = CASE WHEN type = 'Teaware' THEN 0 END, updated_at = datetime('now') WHERE account_id = ? AND id IN ${ID_LIST}`).bind(accountId, idList(gone)),
      db.prepare(`UPDATE seller_teas SET gap = 'gone' WHERE product_id IN ${ID_LIST}`).bind(idList(gone)),
      db.prepare(`UPDATE seller_packs SET available = 0 WHERE account_id = ? AND product_id IN ${ID_LIST} AND available = 1`).bind(accountId, idList(gone)),
    ] : []),
  ];
  const marks = shop ? [
    db.prepare('UPDATE accounts SET name = ?1 WHERE id = ?2 AND name <> ?1').bind(shop.name, accountId),
    db.prepare(`UPDATE sellers SET shop_name = ?, checkout_host = ?, currency = ?, ships_to = ?, shipping_policy_url = ?, left_out = ?,
      last_synced_at = CASE WHEN ? THEN datetime('now') ELSE last_synced_at END, updated_at = datetime('now'), last_sync_error = NULL WHERE account_id = ?`)
      .bind(shop.name, shop.checkoutHost, shop.currency, JSON.stringify(shop.shipsTo), shop.shippingPolicyUrl, JSON.stringify(leftOut.slice(0, 200)), whole ? 1 : 0, accountId),
  ] : [];
  const all = [...writes, ...(writes.length ? settleShelf(db, accountId) : []), ...marks];
  if (all.length) await db.batch(all);
}

/**
 * Every connected shop read again once a day. In between, a shop that has the
 * alert for it says itself which tea changed (sales.ts), and every cart is
 * checked with the shop before anyone pays.
 *
 * The tick is hourly and its jobs share one small allowance, and going over it
 * pauses all of them, so each takes a few shops, the longest untried first, and
 * a few changes. What did not fit goes in on the next tick. A shop that did not
 * answer is tried again after six hours. Twenty-three hours, not twenty-four,
 * so the daily reading does not walk forward an hour each day. A shop not read
 * yet is never read whole here (fillShelf does that), and one that is down does
 * not hold up the rest.
 */
export async function syncEverySeller(env: SellerEnv, fetcher: Fetcher = fetch): Promise<void> {
  const { results } = await env.DB.prepare(`SELECT account_id FROM sellers WHERE shop_host IS NOT NULL AND last_synced_at < datetime('now', '-23 hours')
      AND (last_sync_error IS NULL OR updated_at < datetime('now', '-6 hours')) ORDER BY updated_at LIMIT 3`).all<{ account_id: string }>();
  for (const { account_id } of results) {
    try { await syncSeller(env, account_id, {}, Math.floor(60 / results.length), fetcher); }
    catch (error) { console.error('A seller shop could not be read', { accountId: account_id, code: error instanceof SellerShopError ? error.code : 'failed' }); }
  }
}

// ── What the seller says, on their link ──

export interface SellerChange {
  shop_address?: unknown; pick?: unknown; unpick?: unknown; whole_grams?: unknown; kinds?: unknown;
  ships_from?: unknown; story?: unknown; agree?: unknown; webhook_secret?: unknown;
}

const ids = (value: unknown): string[] => Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string').slice(0, 500) : [];
const entries = (value: unknown): Array<[string, unknown]> => value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value).slice(0, 500) : [];
const KINDS: readonly string[] = [...TEA_TYPES, 'Teaware'];

export async function changeByLink(env: SellerEnv, seller: SellerRow, change: SellerChange, fetcher: Fetcher = fetch): Promise<void> {
  const { DB: db } = env;
  const mine = seller.account_id;
  if (change.shop_address !== undefined) await connectShop(env, seller, change.shop_address, fetcher);
  const writes: D1PreparedStatement[] = [];
  if (change.ships_from !== undefined) {
    if (typeof change.ships_from !== 'string' || !/^[A-Z]{2}$/.test(change.ships_from)) throw new SellerInputError('ships_from', 'Choose the country you ship from.');
    writes.push(db.prepare(`UPDATE sellers SET ships_from = ?, updated_at = datetime('now') WHERE account_id = ?`).bind(change.ships_from, mine));
  }
  if (change.story !== undefined) {
    const story = typeof change.story === 'string' ? change.story.trim() : '';
    if (story.length > 4000) throw new SellerInputError('story', 'Keep it under 4,000 letters.');
    // Once the page is open the owner looks after its words, as for everyone's.
    if (await pageIsOpen(db, seller)) throw new SellerInputError('page_open', 'Your page is open now, so tell Teajia what to change.');
    writes.push(db.prepare(`UPDATE contributors SET beginnings = ?, updated_at = datetime('now') WHERE id = ?`).bind(story || null, seller.person_id));
  }
  if (change.webhook_secret !== undefined) {
    const secret = typeof change.webhook_secret === 'string' ? change.webhook_secret.trim() : '';
    if (!/^[A-Za-z0-9_-]{16,200}$/.test(secret)) throw new SellerInputError('webhook_secret', 'Copy the whole signing key from Shopify.');
    writes.push(db.prepare(`UPDATE sellers SET webhook_secret_encrypted = ?, updated_at = datetime('now') WHERE account_id = ?`).bind(await encryptSecret(secret, env), mine));
  }
  for (const [list, picked] of [[ids(change.pick), 1], [ids(change.unpick), 0]] as const) {
    if (list.length) writes.push(db.prepare(`UPDATE seller_teas SET picked = ? WHERE account_id = ? AND product_id IN ${ID_LIST}`).bind(picked, mine, idList(list)));
  }
  const weights = entries(change.whole_grams);
  for (const [id, grams] of weights) {
    if (typeof grams !== 'number' || !(grams > 0 && grams <= 10_000)) throw new SellerInputError('whole_grams', 'Give the weight in grams.');
    writes.push(db.prepare('UPDATE seller_teas SET whole_grams = ? WHERE account_id = ? AND product_id = ?').bind(grams, mine, id));
  }
  const kinds = entries(change.kinds);
  if (kinds.some(([, kind]) => !KINDS.includes(String(kind)))) throw new SellerInputError('kind', 'Choose the kind of tea.');
  if (change.agree !== undefined) {
    // They agree the share they were shown, not whatever it has become since.
    if (seller.rate_offered === null) throw new SellerInputError('no_rate', 'The share is not set yet.');
    if (change.agree !== seller.rate_offered) throw new SellerInputError('rate_changed', 'The share changed since you opened this page. Read it again.');
    if (!seller.shop_host || !seller.ships_from) throw new SellerInputError('not_ready', 'Connect your shop and say where you ship from first.');
    writes.push(db.prepare(`UPDATE sellers SET rate_agreed = rate_offered, agreed_at = datetime('now'), updated_at = datetime('now') WHERE account_id = ? AND rate_offered = ?`)
      .bind(mine, seller.rate_offered));
  }
  if (writes.length) await db.batch([...writes, ...settleShelf(db, mine)]);
  // A weight or a kind changes how the shop's own words are read, so it is read again.
  if (weights.length || kinds.length) await syncSeller(env, mine, Object.fromEntries(kinds) as Record<string, ShelfKind>, Infinity, fetcher);
}

export async function sellerTeas(db: D1Database, accountId: string) {
  const { results } = await db.prepare(
    `SELECT t.product_id AS id, p.given_name, p.product_name, p.type, p.year, p.image_url, p.description, p.slug, t.picked, t.approved, t.gap, t.original_name, t.original_words,
            (SELECT json_group_array(json_object('label', k.label, 'grams', k.grams, 'price_amount', k.price_amount, 'price_currency', k.price_currency, 'available', k.available))
               FROM (SELECT * FROM seller_packs WHERE product_id = t.product_id ORDER BY position) k) AS packs
       FROM seller_teas t JOIN products p ON p.id = t.product_id WHERE t.account_id = ? ORDER BY p.type, COALESCE(p.given_name, p.product_name)`,
  ).bind(accountId).all<Record<string, any>>();
  return results.map(({ packs, ...tea }) => ({
    ...tea, picked: tea.picked === 1, approved: tea.approved === 1, health_words: setHealthAside(tea.original_words).health,
    packs: listIn<{ label: string; grams: number | null; price_amount: number; price_currency: string; available: number }>(packs),
  })) as Array<Record<string, any>>;
}

export async function sellerPerson(db: D1Database, personId: string | null) {
  return personId ? db.prepare(`SELECT c.id, c.display_name, c.beginnings AS story, c.portrait_url, c.voice_clip_url,
      ${CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL} AS published FROM contributors c WHERE c.id = ?`)
    .bind(personId).first<{ id: string; display_name: string; story: string | null; portrait_url: string | null; voice_clip_url: string | null; published: number }>() : null;
}

/** Whether anyone can already read their page. A person can have one from before they sold here, or keep it after their store closes. */
export const pageIsOpen = async (db: D1Database, seller: SellerRow) =>
  Boolean(seller.public_enabled || (await sellerPerson(db, seller.person_id))?.published);

/** Keep a photograph or a voice note the seller gave on their link. */
export async function keepSellerFile(db: D1Database, seller: SellerRow, slot: 'portrait' | 'voice', url: string): Promise<void> {
  await db.prepare(`UPDATE contributors SET ${slot === 'portrait' ? 'portrait_url' : 'voice_clip_url'} = ?, updated_at = datetime('now') WHERE id = ?`)
    .bind(url, seller.person_id).run();
}

// ── What the owner decides ──

export async function decideSeller(env: SellerEnv, seller: SellerRow, change: {
  open?: boolean; paused?: boolean; rate?: number; approve?: string[]; hide?: string[]; addresses?: string[]; shipsOnlyTo?: string[];
}): Promise<void> {
  const { DB: db } = env;
  const mine = seller.account_id;
  const writes: D1PreparedStatement[] = [];
  if (change.rate !== undefined && change.rate !== seller.rate_offered) {
    // A new share waits for the seller. What they agreed before stands until they do.
    writes.push(db.prepare(`UPDATE sellers SET rate_offered = ?, updated_at = datetime('now') WHERE account_id = ?`).bind(change.rate, mine));
  }
  if (change.open) {
    if (!seller.agreed_at) throw new SellerInputError('not_agreed', `${seller.name} has not agreed the share yet.`);
    writes.push(
      db.prepare('UPDATE seller_teas SET approved = 1 WHERE account_id = ? AND picked = 1').bind(mine),
      db.prepare('UPDATE accounts SET public_enabled = 1 WHERE id = ?').bind(mine),
      db.prepare(`UPDATE contributors SET is_published = 1, unpublished_at = NULL, updated_at = datetime('now') WHERE id = ?`).bind(seller.person_id),
    );
  }
  if (change.addresses) {
    if (change.addresses.some(word => !ADDRESS.test(word) || NOT_A_SELLER.has(word))) {
      throw new SellerInputError('address', 'An address is small letters, numbers and hyphens, and not one Teajia already uses.');
    }
    const { results } = await db.prepare(`SELECT word FROM seller_addresses WHERE account_id <> ? AND word IN ${ID_LIST}`).bind(mine, idList(change.addresses)).all<{ word: string }>();
    if (results.length) throw new SellerInputError('address_taken', `${results[0].word} is another seller\u2019s.`);
    writes.push(
      db.prepare('DELETE FROM seller_addresses WHERE account_id = ?').bind(mine),
      ...change.addresses.map(word => db.prepare('INSERT INTO seller_addresses (word, account_id) VALUES (?, ?)').bind(word, mine)),
    );
  }
  if (change.shipsOnlyTo) {
    if (change.shipsOnlyTo.some(code => !/^[A-Z]{2}$/.test(code))) throw new SellerInputError('ships_only_to', 'Countries are two capital letters, like US.');
    const shop = listIn(seller.ships_to);
    if (change.shipsOnlyTo.length && shop.length && !change.shipsOnlyTo.some(code => shop.includes(code))) throw new SellerInputError('ships_only_to', `${seller.name}\u2019s shop ships to none of those.`);
    writes.push(db.prepare(`UPDATE sellers SET ships_only_to = ?, updated_at = datetime('now') WHERE account_id = ?`).bind(change.shipsOnlyTo.length ? JSON.stringify([...new Set(change.shipsOnlyTo)]) : null, mine));
  }
  if (change.open === false) writes.push(db.prepare('UPDATE accounts SET public_enabled = 0 WHERE id = ?').bind(mine));
  if (change.paused !== undefined) writes.push(db.prepare(`UPDATE sellers SET paused = ?, updated_at = datetime('now') WHERE account_id = ?`).bind(change.paused ? 1 : 0, mine));
  for (const [list, approved] of [[change.approve ?? [], 1], [change.hide ?? [], 0]] as const) {
    if (list.length) writes.push(db.prepare(`UPDATE seller_teas SET approved = ? WHERE account_id = ? AND product_id IN ${ID_LIST}`).bind(approved, mine, idList(list)));
  }
  if (writes.length) await db.batch([...writes, ...settleShelf(db, mine)]);
}

/** Two people's lots of one tea. Each stays its own, since storage changes a tea, and each page shows the other. */
export async function linkSameTea(db: D1Database, productId: string, otherId: string): Promise<boolean> {
  if (productId === otherId) return false;
  const { results } = await db.prepare(`SELECT NULLIF(tea_key, '') AS tea_key FROM products WHERE id IN (?, ?)`).bind(productId, otherId).all<{ tea_key: string | null }>();
  if (results.length !== 2) return false;
  const [one, two] = results.map(row => row.tea_key);
  if (one && two && one !== two) throw new SellerInputError('tied_elsewhere', 'Each of these is already tied to other lots of its own.');
  await db.prepare(`UPDATE products SET tea_key = ? WHERE id IN (?, ?)`).bind(one ?? two ?? `same-${otherId}`, productId, otherId).run();
  return true;
}

// ── What a visitor sees ──

export interface PublicPack { id: string; label: string; grams: number | null; price_amount: number; price_currency: string; price_usd: number; available: boolean }
export interface PublicSeller { slug: string; name: string; person_slug: string | null; ships_to: string[]; ships_from: string | null }

const shownSeller = (seller: SellerRow, person: { id: string; published: number } | null): PublicSeller => ({
  slug: seller.slug, name: seller.name, person_slug: person?.published ? person.id : null, ships_to: reachOf(seller), ships_from: seller.ships_from,
});

/** Whose store this is, so its page stands on the shop's own before its teas have arrived. Null for one of Teajia's own shops. */
export async function publicSeller(db: D1Database, accountId: string): Promise<PublicSeller | null> {
  const seller = await sellerById(db, accountId);
  return seller && shownSeller(seller, await sellerPerson(db, seller.person_id));
}

/**
 * Lay a seller's sizes and their own prices over the public rows of their
 * teas. The first size on sale is the tea's fixed pack, the same shape a
 * personal seller's one pack has, so every list and page that never heard of
 * sellers still shows a true amount at a true price. A price in money with no
 * rate today is left out rather than guessed.
 */
export async function withSellerPacks(
  db: D1Database, accountId: string, rows: Record<string, unknown>[], rates: Map<string, number>,
): Promise<Record<string, unknown>[]> {
  if (!rows.length) return rows;
  const seller = await sellerById(db, accountId);
  if (!seller) return rows;
  const [{ results }, person, finders] = await Promise.all([
    db.prepare(`SELECT product_id, outside_id, label, grams, price_amount, price_currency, available FROM seller_packs
      WHERE account_id = ? ORDER BY product_id, position`).bind(accountId).all<Record<string, any>>(),
    sellerPerson(db, seller.person_id),
    db.prepare(`SELECT p.id, c.id AS slug, c.display_name AS name FROM products p JOIN contributors c ON c.id = p.sourced_by
      WHERE p.account_id = ? AND ${CONTRIBUTOR_EFFECTIVELY_PUBLISHED_SQL}`).bind(accountId).all<{ id: string; slug: string; name: string }>(),
  ]);
  const packs = new Map<string, PublicPack[]>();
  for (const row of results) {
    const rate = lookupRateToUsd(rates, row.price_currency);
    if (!rate) continue;
    packs.set(row.product_id, [...packs.get(row.product_id) ?? [], {
      id: row.outside_id, label: row.label, grams: row.grams, price_amount: row.price_amount, price_currency: row.price_currency,
      price_usd: row.price_amount / rate, available: row.available === 1 && !seller.paused,
    }]);
  }
  const foundBy = new Map(finders.results.map(({ id, ...finder }) => [id, finder]));
  const shown = shownSeller(seller, person);
  return rows.map(row => {
    const teaware = row.type === 'Teaware';
    // A size of tea nobody gave a weight is not offered: every page here says what a pack holds.
    const sizes = (packs.get(String(row.id)) ?? []).filter(pack => teaware || pack.grams);
    const first = sizes.find(pack => pack.available) ?? sizes[0];
    const whose = { seller: shown, found_by: foundBy.get(String(row.id)) ?? null, packs: sizes };
    if (teaware) return { ...row, ...whose, fixed_retail_price_usd: first?.price_usd ?? null, ...(first?.available ? {} : { quantity_units: 0 }) };
    return {
      ...row, ...whose, fixed_retail_price_usd: null, sold_in_whole_units: 1,
      retail_price_per_gram_usd: first ? first.price_usd / first.grams! : null,
      piece_weight_g: first?.grams ?? null,
      ...(first ? { exact_pack_price_usd: first.price_usd } : {}),
      ...(first?.available ? {} : { stock_grams: 0 }),
    };
  });
}

/** The open seller a tea belongs to, by its id or its readable address. `shownTo` is a store this request was let into before it opens (address.ts). */
export async function sellerOfTea(db: D1Database, key: string, shownTo: string | null = null): Promise<string | null> {
  return (await db.prepare(`SELECT p.account_id FROM products p JOIN sellers s ON s.account_id = p.account_id
    JOIN accounts a ON a.id = p.account_id AND (a.public_enabled = 1 OR a.id = ?2) AND a.status = 'active' WHERE p.id = ?1 OR p.slug = ?1 LIMIT 1`)
    .bind(key, shownTo).first<{ account_id: string }>())?.account_id ?? null;
}

/** Who else here has the same tea, when one of the two is a seller. */
export async function sameTeaElsewhere(db: D1Database, productId: string): Promise<Array<{ product_id: string; account_id: string }>> {
  return (await db.prepare(
    `SELECT other.id AS product_id, other.account_id FROM products tea
       JOIN products other ON other.tea_key = tea.tea_key AND other.account_id <> tea.account_id
      WHERE tea.id = ? AND COALESCE(tea.tea_key, '') <> ''
        AND EXISTS (SELECT 1 FROM sellers s WHERE s.account_id IN (tea.account_id, other.account_id))
      LIMIT 6`,
  ).bind(productId).all<{ product_id: string; account_id: string }>()).results;
}

// ── Handing the cart over ──

export interface HandoffInput {
  lines: Array<{ packId: string; quantity: number }>; country: string | null; userId: string | null; keepInChest: boolean;
  /** Only ask what the shop would charge, without going on to its checkout. */
  quoteOnly: boolean;
}
export type HandoffRefusal = { error: 'gone' | 'does_not_ship' | 'fewer_left' | 'shop_unavailable'; message: string; pack_id?: string };

export function readHandoff(body: unknown): Omit<HandoffInput, 'userId'> | null {
  const { lines, country, keep_in_chest, quote_only } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (!Array.isArray(lines) || !lines.length || lines.length > 50) return null;
  const read = lines.map(line => (line && typeof line === 'object' ? line : {}) as Record<string, unknown>);
  if (!read.every(line => typeof line.pack_id === 'string' && Number.isInteger(line.quantity) && Number(line.quantity) >= 1 && Number(line.quantity) <= 99)) return null;
  if (country != null && (typeof country !== 'string' || !/^[A-Z]{2}$/.test(country))) return null;
  return {
    lines: read.map(line => ({ packId: String(line.pack_id), quantity: Number(line.quantity) })),
    country: (country as string | undefined) ?? null, keepInChest: keep_in_chest === true, quoteOnly: quote_only === true,
  };
}

export async function handOverCart(env: SellerEnv, seller: SellerRow, input: HandoffInput, fetcher: Fetcher = fetch) {
  const refuse = (error: HandoffRefusal['error'], message: string, pack_id?: string): HandoffRefusal => ({ error, message, ...(pack_id ? { pack_id } : {}) });
  const shut = `${seller.name}\u2019s shop did not answer. Please try again shortly.`;
  if (!seller.shop_host || seller.paused) return refuse('shop_unavailable', `${seller.name} is not taking orders right now.`);
  const shipsTo = reachOf(seller);
  if (input.country && shipsTo.length && !shipsTo.includes(input.country)) return refuse('does_not_ship', `${seller.name} does not ship there.`);

  const wanted = new Map<string, number>();
  for (const line of input.lines) wanted.set(line.packId, (wanted.get(line.packId) ?? 0) + line.quantity);
  const { results: packs } = await env.DB.prepare(
    `SELECT k.outside_id, k.product_id, k.label, k.grams, k.price_amount, k.price_currency, COALESCE(p.given_name, p.product_name) AS name FROM seller_packs k
       JOIN products p ON p.id = k.product_id AND p.account_id = k.account_id AND p.shown_in_shop = 1 AND p.status = 'Active'
      WHERE k.account_id = ? AND k.available = 1 AND k.outside_id IN ${ID_LIST}`,
  ).bind(seller.account_id, idList(wanted.keys())).all<Record<string, any>>();
  const missing = [...wanted.keys()].find(id => !packs.some(pack => pack.outside_id === id));
  if (missing) return refuse('gone', 'This one is no longer on sale. Take it out to go on.', missing);

  const handoffId = `tj_${crypto.randomUUID().replace(/-/g, '')}`;
  const lines = packs.map(pack => ({ ...pack, quantity: wanted.get(pack.outside_id)! })) as Array<Record<string, any>>;
  let cart;
  try {
    cart = await createCart(seller.shop_host, {
      handoffId, country: input.country, lines: lines.map(line => ({ outsideId: line.outside_id as string, quantity: line.quantity })),
    }, fetcher);
  } catch (error) {
    return error instanceof SellerShopError && error.code === 'cart_refused' ? refuse('gone', error.message) : refuse('shop_unavailable', shut);
  }
  const short = lines.find(line => (cart.held.get(line.outside_id) ?? 0) < line.quantity);
  if (short) return refuse('fewer_left', `${seller.name} has fewer of ${short.name} left. Lower the number to go on.`, short.outside_id);

  const quote = {
    amount: cart.amount, currency: cart.currency, shipping_from: cart.shippingFrom,
    price_changed: lines.some(line => line.price_currency !== cart.currency)
      || Math.abs(lines.reduce((sum, line) => sum + line.price_amount * line.quantity, 0) - cart.amount) > 0.005,
  };
  if (input.quoteOnly) return { quote };
  if (!isOwnCheckout(cart.checkoutUrl, [seller.shop_host, seller.checkout_host])) {
    console.error('A seller checkout pointed somewhere else', { accountId: seller.account_id });
    return refuse('shop_unavailable', shut);
  }
  await env.DB.prepare('INSERT INTO seller_handoffs (id, account_id, user_id, keep_in_chest, lines_json) VALUES (?, ?, ?, ?, ?)')
    .bind(handoffId, seller.account_id, input.userId, input.userId && input.keepInChest ? 1 : 0, JSON.stringify(lines)).run();
  return { quote, checkout_url: cart.checkoutUrl };
}

export const shopCurrency = (seller: SellerRow) => canonicalCurrency(seller.currency) ?? 'USD';
