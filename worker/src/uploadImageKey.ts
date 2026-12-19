type UploadEnv = { DB: D1Database };

/**
 * Where a staff photo upload (/api/upload-image) is kept in the media bucket.
 *
 * A tea's photo lives under the shop's products, by its slot when it names
 * one. A person's photo (their portrait, face or a gallery picture, placed
 * from Manage) lives under that person, `people/<page id>/`, beside what they
 * upload on their own page, so a person's portrait is never kept as a shop
 * product photo (people-1, 2026-12-02). A page not yet saved has no id, so its
 * photo waits under the shop's people. Stored addresses are never rewritten:
 * older portraits keep the product address they were saved with.
 */
export type UploadImageKey = { key: string } | { error: string; status: number };

const PRODUCT_SLOTS = new Set(['main', '1', '2', 'bag']);
const SAFE_ID = /^[a-zA-Z0-9_-]+$/;

export async function uploadImageKey(env: UploadEnv, accountId: string, form: FormData, ext: string): Promise<UploadImageKey> {
  const field = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value.trim() : '';
  };
  const id = crypto.randomUUID();

  if (field('for') === 'person') {
    const personId = field('person_id');
    if (!personId) return { key: `accounts/${accountId}/people/${id}.${ext}` };
    if (!SAFE_ID.test(personId)) return { error: 'Invalid person_id', status: 400 };
    const person = await env.DB.prepare('SELECT id FROM contributors WHERE id = ? AND account_id = ?').bind(personId, accountId).first();
    if (!person) return { error: 'Person not found', status: 404 };
    return { key: `people/${personId}/${id}.${ext}` };
  }

  const productId = field('product_id');
  const slot = field('slot');
  if (productId && PRODUCT_SLOTS.has(slot)) {
    if (!SAFE_ID.test(productId)) return { error: 'Invalid product_id', status: 400 };
    // The product must belong to this account before a caller may overwrite its stable key.
    const product = await env.DB.prepare('SELECT id FROM products WHERE id = ? AND account_id = ?').bind(productId, accountId).first();
    if (!product) return { error: 'Product not found', status: 404 };
    return { key: `accounts/${accountId}/products/${productId}/${slot}.${ext}` };
  }
  return { key: `accounts/${accountId}/products/${id}.${ext}` };
}
