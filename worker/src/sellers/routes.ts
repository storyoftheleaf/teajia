// The addresses a seller, a buyer and a seller's shop speak to. Each takes its
// own small piece of the worker, so the rules in sellers.ts and sales.ts can be
// read without them.

import { viewLink } from './address';
import { hearShop, rereadTea, salesOf } from './sales';
import {
  changeByLink, connectShop, decideSeller, handOverCart, inviteSeller, listSellers, reachOf, readHandoff, SellerInputError, sellerByLink, sellerBySlug, sellerPerson, sellerSummary, sellerTeas, sellerWords, stageOf,
  type SellerChange, type SellerEnv, type SellerRow,
} from './sellers';
import { SellerShopError, shopHost } from './shopify';

const answer = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' },
});
export const sellerNotFound = () => answer({ error: 'This link is not open.', code: 'seller_not_found' }, 404);

/** Everything the seller's own page shows. The link is theirs and the owner's, so nothing here is for buyers. */
export async function sellerPage(env: SellerEnv, seller: SellerRow, apiOrigin: string): Promise<Response> {
  const [teas, person, sales, own, photos, view] = await Promise.all([
    sellerTeas(env.DB, seller.account_id), sellerPerson(env.DB, seller.person_id), salesOf(env.DB, seller),
    sellerWords(env.DB, seller.account_id),
    env.DB.prepare(`SELECT COALESCE(SUM(json_array_length(photos_waiting)), 0) AS waiting FROM seller_teas WHERE account_id = ? AND photos_waiting <> '[]'`).bind(seller.account_id).first<{ waiting: number }>(),
    // The address exists once the owner has set the share (deploy-worker.yml).
    seller.public_enabled || seller.rate_offered === null ? null : viewLink(env.DB, seller),
  ]);
  return answer({
    name: seller.name, web_address: own.length ? `${own[0]}.teajia.com` : null, view_link: view, stage: stageOf(seller), paused: seller.paused === 1,
    shop: seller.shop_host && { address: seller.shop_host, name: seller.shop_name, currency: seller.currency, last_read: seller.last_synced_at, trouble: seller.last_sync_error },
    ships_from: seller.ships_from, ships_to: reachOf(seller), ships_limited: seller.ships_only_to !== null, photos_coming: photos!.waiting, not_teas: JSON.parse(seller.left_out),
    teas, person: person && { slug: person.id, name: person.display_name, story: person.story, portrait_url: person.portrait_url, voice_clip_url: person.voice_clip_url },
    share: { offered: seller.rate_offered, agreed: seller.rate_agreed, agreed_at: seller.agreed_at },
    // The site's own pages reach the worker by its workers.dev name, which means nothing to a seller.
    alerts: { address: `${/\.workers\.dev$/.test(new URL(apiOrigin).hostname) ? 'https://api.teajia.com' : apiOrigin}/api/webhooks/shopify/${seller.webhook_key}`, key_saved: Boolean(seller.webhook_secret_encrypted), last_heard: seller.last_heard_at },
    sales,
  });
}

/** A change to a whole shelf can use up what one request may do, so reading it back can be refused though it is kept. The page then reads itself again. */
const saidBack = async (read: () => Promise<Response>): Promise<Response> => {
  try { return await read(); } catch (error) { console.error('A kept change could not be read back', error); return answer({ saved: true }); }
};

export async function changeSellerPage(env: SellerEnv, token: string, request: Request): Promise<Response> {
  const seller = await sellerByLink(env.DB, token);
  if (!seller) return sellerNotFound();
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return answer({ error: 'Nothing to change.', code: 'invalid_body' }, 400);
  try {
    await changeByLink(env, seller, body as SellerChange);
  } catch (error) {
    if (error instanceof SellerInputError) return answer({ error: error.message, code: error.code }, 400);
    if (error instanceof SellerShopError) return answer({ error: error.message, code: error.code }, 502);
    throw error;
  }
  return saidBack(async () => sellerPage(env, (await sellerByLink(env.DB, token))!, new URL(request.url).origin));
}

// ── The owner's list, in Manage. The caller has already been shown to be Teajia's owner. ──

type OwnerEnv = SellerEnv & { APP_URL?: string };
const refusal = (error: unknown): Response => {
  if (error instanceof SellerInputError) return answer({ error: error.message, code: error.code }, 400);
  if (error instanceof SellerShopError) return answer({ error: error.message, code: error.code }, 502);
  throw error;
};

export async function ownerSellers(env: OwnerEnv): Promise<Response> {
  return answer({ sellers: (await listSellers(env.DB)).map(seller => sellerSummary(seller, env.APP_URL)) });
}

/** A private shop, page and link for someone new. When their shop's address is given, its teas follow the answer (fillShelf). */
export async function ownerInvites(env: OwnerEnv, request: Request, stewardAccountId: string): Promise<Response> {
  const body = (await request.json().catch(() => null) ?? {}) as Record<string, unknown>;
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const address = typeof body.shop_address === 'string' ? body.shop_address.trim() : '';
  if (!name) return answer({ error: 'Say what the seller is called.', code: 'name' }, 400);
  if (address) {
    const host = shopHost(address);
    if (!host) return answer({ error: 'That is not a web address. It looks like yourshop.com.', code: 'shop_address' }, 400);
    // Asked before anything is made, so pressing twice never makes the same seller twice.
    if ((await listSellers(env.DB)).some(seller => seller.shop_host === host)) return answer({ error: 'That shop is already here.', code: 'taken' }, 409);
  }
  try {
    const made = await inviteSeller(env, { name, rate: null, contributorId: null, stewardAccountId });
    // The link stands even when the shop does not answer: they can give the address on it themselves.
    let trouble: string | null = null;
    if (address) {
      try { await connectShop(env, made, address); }
      catch (error) { trouble = ((await refusal(error).json()) as { error: string }).error; }
    }
    return answer({ seller: sellerSummary((await sellerByLink(env.DB, made.link_token))!, env.APP_URL), trouble }, 201);
  } catch (error) { return refusal(error); }
}

/** Where their teas go for now. The share and opening a seller are not here: those are shown and agreed step by step (change_seller). */
export async function ownerChanges(env: OwnerEnv, slug: string, request: Request): Promise<Response> {
  const seller = await sellerBySlug(env.DB, slug);
  if (!seller) return answer({ error: 'Seller not found', code: 'seller_not_found' }, 404);
  const { ships_only_to: only } = (await request.json().catch(() => null) ?? {}) as Record<string, unknown>;
  if (!Array.isArray(only) || !only.every(code => typeof code === 'string')) return answer({ error: 'Choose the countries.', code: 'ships_only_to' }, 400);
  try {
    await decideSeller(env, seller, { shipsOnlyTo: only });
  } catch (error) { return refusal(error); }
  return answer({ seller: sellerSummary((await sellerBySlug(env.DB, slug))!, env.APP_URL) });
}

/** A buyer's teas from one seller, priced by that seller's shop, or handed to its checkout. */
export async function handOver(env: SellerEnv, slug: string, request: Request, userId: string | null): Promise<Response> {
  const input = readHandoff(await request.json().catch(() => null));
  if (!input) return answer({ error: 'Choose at least one tea.', code: 'invalid_cart' }, 400);
  const seller = await sellerBySlug(env.DB, slug);
  if (!seller || !seller.public_enabled) return answer({ error: 'Store not found', code: 'seller_not_found' }, 404);
  const result = await handOverCart(env, seller, { ...input, userId });
  if ('error' in result) return answer({ error: result.message, code: result.error, pack_id: result.pack_id }, result.error === 'shop_unavailable' ? 503 : 409);
  return answer(result);
}

const LARGEST_ALERT = 1024 * 1024;

export async function hearShopAlert(env: SellerEnv, key: string, request: Request, after: (work: Promise<unknown>) => void = () => {}): Promise<Response> {
  if (Number(request.headers.get('Content-Length') ?? 0) > LARGEST_ALERT) return answer({ error: 'Too large' }, 413);
  const body = await request.text();
  if (body.length > LARGEST_ALERT) return answer({ error: 'Too large' }, 413);
  const { status, tea } = await hearShop(env, { key, topic: request.headers.get('X-Shopify-Topic'), signature: request.headers.get('X-Shopify-Hmac-Sha256'), body });
  if (tea) after(rereadTea(env, tea));
  return answer({ ok: status === 200 }, status);
}
