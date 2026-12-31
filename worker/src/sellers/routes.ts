// The addresses a seller, a buyer and a seller's shop speak to. Each takes its
// own small piece of the worker, so the rules in sellers.ts and sales.ts can be
// read without them.

import { hearShop, salesOf } from './sales';
import {
  changeByLink, handOverCart, reachOf, readHandoff, SellerInputError, sellerByLink, sellerBySlug, sellerPerson, sellerTeas, sellerWords, stageOf,
  type SellerChange, type SellerEnv, type SellerRow,
} from './sellers';
import { SellerShopError } from './shopify';

const answer = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' },
});
export const sellerNotFound = () => answer({ error: 'This link is not open.', code: 'seller_not_found' }, 404);

/** Everything the seller's own page shows. The link is theirs and the owner's, so nothing here is for buyers. */
export async function sellerPage(env: SellerEnv, seller: SellerRow, apiOrigin: string): Promise<Response> {
  const [teas, person, sales, own, photos] = await Promise.all([
    sellerTeas(env.DB, seller.account_id), sellerPerson(env.DB, seller.person_id), salesOf(env.DB, seller),
    sellerWords(env.DB, seller.account_id),
    env.DB.prepare(`SELECT COALESCE(SUM(json_array_length(photos_waiting)), 0) AS waiting FROM seller_teas WHERE account_id = ? AND photos_waiting <> '[]'`).bind(seller.account_id).first<{ waiting: number }>(),
  ]);
  return answer({
    name: seller.name, web_address: own.length ? `${own[0]}.teajia.com` : null, stage: stageOf(seller), paused: seller.paused === 1,
    shop: seller.shop_host && { address: seller.shop_host, name: seller.shop_name, currency: seller.currency, last_read: seller.last_synced_at, trouble: seller.last_sync_error },
    ships_from: seller.ships_from, ships_to: reachOf(seller), ships_limited: seller.ships_only_to !== null, photos_coming: photos!.waiting, not_teas: JSON.parse(seller.left_out),
    teas, person: person && { slug: person.id, name: person.display_name, story: person.story, portrait_url: person.portrait_url, voice_clip_url: person.voice_clip_url },
    share: { offered: seller.rate_offered, agreed: seller.rate_agreed, agreed_at: seller.agreed_at },
    alerts: { address: `${apiOrigin}/api/webhooks/shopify/${seller.webhook_key}`, key_saved: Boolean(seller.webhook_secret_encrypted), last_heard: seller.last_heard_at },
    sales,
  });
}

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
  return sellerPage(env, (await sellerByLink(env.DB, token))!, new URL(request.url).origin);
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

export async function hearShopAlert(env: SellerEnv, key: string, request: Request): Promise<Response> {
  if (Number(request.headers.get('Content-Length') ?? 0) > LARGEST_ALERT) return answer({ error: 'Too large' }, 413);
  const body = await request.text();
  if (body.length > LARGEST_ALERT) return answer({ error: 'Too large' }, 413);
  const status = await hearShop(env, { key, topic: request.headers.get('X-Shopify-Topic'), signature: request.headers.get('X-Shopify-Hmac-Sha256'), body });
  return answer({ ok: status === 200 }, status);
}
