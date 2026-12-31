// A seller's photographs, copied into Teajia's own storage. The site shows a
// photograph from nowhere else, and a picture they later take down in their
// shop should not go blank here. A shop can have hundreds, so they come in a
// few at a time, every tea's lead before anyone's second.

import { readAgentPhoto } from '../mcpTools/curatePhotos';
import { looksLikeImage, storeOnShop } from '../mcpTools/supplierPhoto';
import type { SellerEnv } from './sellers';

type PhotoEnv = SellerEnv & { MEDIA_BUCKET?: R2Bucket };
interface Waiting { product_id: string; account_id: string; photos_waiting: string }

/** After this many misses a tea's remaining photographs are let go, so one broken picture is not asked for forever. */
const MOST_MISSES = 5;
const AT_ONCE = 5;

/** The shop's own picture host scales as it serves, so a phone's 20 MB original is never fetched. */
const asked = (url: string) => { const at = new URL(url); at.searchParams.set('width', '1600'); return at.toString(); };
const fromShop = (url: unknown): url is string => typeof url === 'string' && /^https:\/\/cdn\.shopify\.com\//.test(url);

async function bringOne(env: PhotoEnv, tea: Waiting): Promise<Waiting | null> {
  const { DB: db } = env;
  const [url, ...rest] = JSON.parse(tea.photos_waiting) as unknown[];
  let kept: string | null = null;
  try {
    if (fromShop(url)) {
      const photo = await readAgentPhoto({ image_url: asked(url) });
      if (looksLikeImage(photo.bytes, photo.type)) kept = (await storeOnShop(env as never, env.MEDIA_BUCKET!, tea.account_id, photo, 'storefront', tea.product_id)).url;
    }
  } catch (error) {
    console.error('A seller photograph did not come', { productId: tea.product_id, error: error instanceof Error ? error.message : 'failed' });
  }
  if (!kept) {
    // To the back of the line, and one more miss.
    const later = JSON.stringify([...rest, url]);
    await db.prepare(`UPDATE seller_teas SET photos_missed = photos_missed + 1, photos_waiting = CASE WHEN photos_missed + 1 >= ${MOST_MISSES} THEN '[]' ELSE ? END
      WHERE product_id = ? AND photos_waiting = ?`).bind(later, tea.product_id, tea.photos_waiting).run();
    return null;
  }
  // Each write checks nobody else brought this one meanwhile; the last lets go of it.
  const left = JSON.stringify(rest);
  await db.batch([
    db.prepare(`UPDATE products SET additional_images = CASE WHEN image_url IS NULL THEN additional_images ELSE json_insert(COALESCE(additional_images, '[]'), '$[#]', ?1) END,
      image_url = COALESCE(image_url, ?1), updated_at = datetime('now') WHERE id = ?2 AND EXISTS (SELECT 1 FROM seller_teas WHERE product_id = ?2 AND photos_waiting = ?3)`)
      .bind(kept, tea.product_id, tea.photos_waiting),
    db.prepare(`UPDATE tea_profiles SET canonical_photos = (SELECT additional_images FROM products WHERE id = ?), image_url = (SELECT image_url FROM products WHERE id = ?) WHERE id = ?
      AND EXISTS (SELECT 1 FROM seller_teas WHERE product_id = ? AND photos_waiting = ?)`)
      .bind(tea.product_id, tea.product_id, `prof_${tea.product_id}`, tea.product_id, tea.photos_waiting),
    db.prepare('UPDATE seller_teas SET photos_waiting = ? WHERE product_id = ? AND photos_waiting = ?').bind(left, tea.product_id, tea.photos_waiting),
  ]);
  return rest.length ? { ...tea, photos_waiting: left } : null;
}

/** Bring in up to `most` waiting photographs, one seller's or everyone's. */
export async function bringPhotos(env: PhotoEnv, most: number, accountId: string | null = null): Promise<void> {
  if (!env.MEDIA_BUCKET) return;
  let { results: line } = await env.DB.prepare(
    `SELECT t.product_id, t.account_id, t.photos_waiting FROM seller_teas t JOIN products p ON p.id = t.product_id
      WHERE t.photos_waiting <> '[]' AND (?1 IS NULL OR t.account_id = ?1) ORDER BY p.image_url IS NOT NULL, t.picked DESC, t.product_id LIMIT ?2`,
  ).bind(accountId, most).all<Waiting>();
  let left = most;
  while (line.length && left > 0) {
    const next: Waiting[] = [];
    for (let at = 0; at < line.length && left > 0; at += AT_ONCE) {
      const some = line.slice(at, at + Math.min(AT_ONCE, left));
      left -= some.length;
      next.push(...(await Promise.all(some.map(tea => bringOne(env, tea)))).filter((tea): tea is Waiting => tea !== null));
    }
    line = next;
  }
}
