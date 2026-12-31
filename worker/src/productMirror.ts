import { isPersonalOffer } from './personalOfferNetwork';

type MirrorRow = Record<string, unknown>;

/** The profile and listing a tea's product row is mirrored to, column by column. A list too long for a statement each writes these itself. */
export function productMirrorRows(productId: string, accountId: string, body: Record<string, any>, forceDraftListing = false): { profile: MirrorRow; listing: MirrorRow } {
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

  const profile = {
    id: `prof_${productId}`,
    slug,
    originated_by_account_id: accountId,
    curated_by_account_id: accountId,
    name: body.product_name ?? null,
    chinese_name: body.chinese_name ?? null,
    type: body.type ?? null,
    form: body.form ?? null,
    origin_country: body.origin_country ?? null,
    origin_region: body.origin_region ?? null,
    harvest_year: body.year ?? null,
    description: body.description ?? null,
    lore: body.lore ?? null,
    processing_notes: body.processing_notes ?? null,
    terroir: body.terroir ?? null,
    mood: body.mood ?? null,
    experience: body.experience ?? null,
    tasting_notes: body.tasting_notes ?? '[]',
    image_url: body.image_url ?? null,
    canonical_photos: body.additional_images ?? '[]',
    network_visible: networkVisible,
    status: profileStatus,
  };
  const listing = {
    id: `list_${productId}`,
    account_id: accountId,
    profile_id: `prof_${productId}`,
    stock_grams: body.stock_grams ?? 0,
    low_stock_threshold: body.low_stock_threshold ?? 100,
    recheck_stock: body.recheck_stock ?? 0,
    fixed_retail_price_usd: body.fixed_retail_price_usd ?? null,
    // NULL when unstated: the row follows the shop markup rather than carrying a copy that can drift. See worker/src/markup.ts.
    markup_multiplier: body.markup_multiplier ?? null,
    vendor: body.vendor ?? null,
    vendor_id: body.vendor_id ?? null,
    /* NULL, not 0 and not 'USD'. The mirror is fed by every create door
       including the three intake ones, which land teas whose cost this shop
       does not know. `?? 0` made the listing say the tea was free and
       `?? 'USD'` made it say the nothing was paid in dollars, so the mirror
       reimplemented both halves of the schema default it exists to copy. A row
       that was never told a cost says so. */
    cost_amount: body.cost_amount ?? null,
    cost_currency: body.cost_currency ?? null,
    /* The provenance is COPIED from the product row, never re-derived from the
       currency sitting next to it. The update mirror already carried this
       column; leaving it off the create mirror meant even a stamped single
       create produced a listing saying nobody had answered. Copying is also the
       only correct rule: the compass promotion writes a currency it took from a
       compass entry and deliberately does not stamp it, and a mirror that read
       the currency would stamp the listing while the product stayed honest. */
    cost_currency_source: body.cost_currency_source ?? null,
    // NULL, not 0: nobody has entered a rate, so pricing applies the shop
    // default. A stored 0 is Adrian saying this one ships free.
    shipping_rate_per_kg: body.shipping_rate_per_kg ?? null,
    quantity_purchased: body.quantity_purchased ?? null,
    source_compass_entry_id: body.source_compass_entry_id ?? null,
    stock_verified_at: body.stock_verified_at ?? null,
    is_personal: body.is_personal ?? 0,
    can_reorder: body.can_reorder ?? 0,
    is_public: body.is_public ?? 1,
    is_featured: body.is_featured ?? 0,
    is_curated: body.is_curated ?? 0,
    is_sample: body.is_sample ?? 0,
    in_transit: body.in_transit ?? 0,
    show_wisdom: body.show_wisdom ?? 1,
    is_custom_wisdom: body.is_custom_wisdom ?? 0,
    status: listingStatus,
    sold_out_at: body.sold_out_at ?? null,
    tasting: body.tasting ?? '{}',
    tasting_source: body.tasting_source ?? null,
    owner_user_id: body.owner_user_id ?? null,
    shown_in_shop: body.shown_in_shop ?? 1,
    inventory_purpose: body.inventory_purpose ?? null,
    stock_known_at: body.stock_known_at ?? null,
    legacy_product_id: productId,
  };
  return { profile, listing };
}

// Build INSERT statements for the profile + listing pair when a new tea product
// is created. Skips teaware. Mirrors the migration 048 backfill shape so old
// and new rows look identical regardless of which path created them.
export function buildProductMirrorInserts(
  env: { DB: D1Database }, productId: string, accountId: string, body: Record<string, any>, forceDraftListing = false, requireProduct = false,
): D1PreparedStatement[] {
  // Teaware: no profile/listing row per the rollout plan.
  if (body.type === 'Teaware') return [];

  const { profile, listing } = productMirrorRows(productId, accountId, body, forceDraftListing);
  const insert = (table: string, row: MirrorRow) => {
    const columns = Object.keys(row);
    return env.DB.prepare(`INSERT INTO ${table} (${columns.join(', ')}) SELECT ${columns.map(() => '?').join(', ')}
      ${requireProduct ? 'WHERE EXISTS (SELECT 1 FROM products WHERE id = ?)' : ''}`).bind(...Object.values(row), ...(requireProduct ? [productId] : []));
  };
  return [insert('tea_profiles', profile), insert('product_listings', listing)];
}
