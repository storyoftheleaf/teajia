import { isPersonalOffer } from './personalOfferNetwork';

// Build INSERT statements for the profile + listing pair when a new tea product
// is created. Skips teaware. Mirrors the migration 048 backfill shape so old
// and new rows look identical regardless of which path created them.
export function buildProductMirrorInserts(
  env: { DB: D1Database }, productId: string, accountId: string, body: Record<string, any>, forceDraftListing = false, requireProduct = false,
): D1PreparedStatement[] {
  // Teaware: no profile/listing row per the rollout plan.
  if (body.type === 'Teaware') return [];

  // Slug: same shape as migration backfill, tea_key (or name+year) + product id suffix.
  const baseSlug = String(body.tea_key || (body.product_name + (body.year ? `-${body.year}` : '')) || productId)
    .toLowerCase().replace(/['']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const slug = `${baseSlug}-${productId.slice(0, 6)}`.replace(/-+/g, '-');

  // network_visible: same gating as migration backfill.
  const networkVisible = (body.is_public === undefined || !!body.is_public)
    && !body.is_personal
    && !body.is_sample
    && !isPersonalOffer(body) ? 1 : 0;

  // Status mapping: products legacy values → profile lifecycle.
  const profileStatus = body.status === 'Archived' ? 'archived'
    : body.status === 'Draft' ? 'draft'
    : 'published';
  const listingStatus = body.status === 'Archived' ? 'archived'
    : forceDraftListing ? 'draft'
    : 'active';

  const productGuard = requireProduct ? 'WHERE EXISTS (SELECT 1 FROM products WHERE id = ?)' : '';
  const profileInsert = env.DB.prepare(`
    INSERT INTO tea_profiles (
      id, slug, originated_by_account_id, curated_by_account_id,
      name, chinese_name, type, form,
      origin_country, origin_region, harvest_year,
      description, lore, processing_notes, terroir, mood, experience,
      tasting_notes, image_url, canonical_photos,
      network_visible, status
    ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    ${productGuard}
  `).bind(
    `prof_${productId}`, slug, accountId, accountId,
    body.product_name ?? null, body.chinese_name ?? null, body.type ?? null, body.form ?? null,
    body.origin_country ?? null, body.origin_region ?? null, body.year ?? null,
    body.description ?? null, body.lore ?? null, body.processing_notes ?? null,
    body.terroir ?? null, body.mood ?? null, body.experience ?? null,
    body.tasting_notes ?? '[]',
    body.image_url ?? null,
    body.additional_images ?? '[]',
    networkVisible, profileStatus,
    ...(requireProduct ? [productId] : []),
  );

  const listingInsert = env.DB.prepare(`
    INSERT INTO product_listings (
      id, account_id, profile_id,
      stock_grams, low_stock_threshold, recheck_stock,
      /* markup_multiplier is written as NULL when unstated: the row follows the
         shop markup rather than carrying a copy of it that can drift. See
         worker/src/markup.ts. */
      fixed_retail_price_usd, markup_multiplier,
      vendor, vendor_id, cost_amount, cost_currency, cost_currency_source,
      shipping_rate_per_kg, quantity_purchased, source_compass_entry_id,
      stock_verified_at,
      is_personal, can_reorder, is_public, is_featured, is_curated, is_sample, in_transit,
      show_wisdom, is_custom_wisdom,
      status, sold_out_at,
      tasting, tasting_source,
      owner_user_id, shown_in_shop, inventory_purpose, stock_known_at,
      legacy_product_id
    ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    ${productGuard}
  `).bind(
    `list_${productId}`, accountId, `prof_${productId}`,
    body.stock_grams ?? 0, body.low_stock_threshold ?? 100, body.recheck_stock ?? 0,
    body.fixed_retail_price_usd ?? null, body.markup_multiplier ?? null,
    body.vendor ?? null, body.vendor_id ?? null,
    /* NULL, not 0 and not 'USD'. The mirror is fed by every create door
       including the three intake ones, which land teas whose cost this shop
       does not know. `?? 0` made the listing say the tea was free and
       `?? 'USD'` made it say the nothing was paid in dollars, so the mirror
       reimplemented both halves of the schema default it exists to copy. A row
       that was never told a cost says so. */
    body.cost_amount ?? null, body.cost_currency ?? null,
    /* The provenance is COPIED from the product row, never re-derived from the
       currency sitting next to it. The update mirror already carried this
       column; leaving it off the create mirror meant even a stamped single
       create produced a listing saying nobody had answered. Copying is also the
       only correct rule: the compass promotion writes a currency it took from a
       compass entry and deliberately does not stamp it, and a mirror that read
       the currency would stamp the listing while the product stayed honest. */
    body.cost_currency_source ?? null,
    // NULL, not 0: nobody has entered a rate, so pricing applies the shop
    // default. A stored 0 is Adrian saying this one ships free.
    body.shipping_rate_per_kg ?? null, body.quantity_purchased ?? null, body.source_compass_entry_id ?? null,
    body.stock_verified_at ?? null,
    body.is_personal ?? 0, body.can_reorder ?? 0, body.is_public ?? 1, body.is_featured ?? 0,
    body.is_curated ?? 0, body.is_sample ?? 0, body.in_transit ?? 0,
    body.show_wisdom ?? 1, body.is_custom_wisdom ?? 0,
    listingStatus, body.sold_out_at ?? null,
    body.tasting ?? '{}', body.tasting_source ?? null,
    body.owner_user_id ?? null, body.shown_in_shop ?? 1,
    body.inventory_purpose ?? null, body.stock_known_at ?? null,
    productId,
    ...(requireProduct ? [productId] : []),
  );

  return [profileInsert, listingInsert];
}
