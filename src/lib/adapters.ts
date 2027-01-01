import type { PublicProduct, PublicProductType, InventoryItem } from '../types';
import { warePieceUsd } from './teaPricing';
import { splitNameYear } from './teaNameYear';
import { writtenProse } from '../../shared/writtenProse';

/**
 * Normalize raw product JSON from the public endpoints into PublicProduct.
 *
 * Exported because `usePublicProducts` used to keep a second hand-written copy
 * of this mapping for the legacy `/api/products/public` endpoint, and the two
 * drifted: the copy never learned `moodTags`, `flavorTags` or `cultivar`, so
 * the default Bali storefront (which is every reader who has not switched
 * stores) resolved no plant on any product page while a store-scoped one did.
 * Two mappings for one payload is one mapping too many.
 */
/** The seller as a store or a tea carries them. */
export const readSeller = (seller: any): NonNullable<PublicProduct['seller']> => ({
  slug: seller.slug, name: seller.name, personSlug: seller.person_slug ?? null,
  shipsTo: Array.isArray(seller.ships_to) ? seller.ships_to : [], shipsFrom: seller.ships_from ?? null,
});

/** Who sells it and in what sizes, for a tea that is not the shop's own. */
function soldBy(p: any): Pick<PublicProduct, 'seller' | 'foundBy' | 'packs'> {
  if (!p.seller?.slug) return {};
  return {
    seller: readSeller(p.seller),
    foundBy: p.found_by ?? undefined,
    packs: (Array.isArray(p.packs) ? p.packs : []).map((pack: any) => ({
      id: pack.id, label: pack.label, grams: pack.grams ?? null, amount: pack.price_amount, currency: pack.price_currency, usd: pack.price_usd, available: pack.available === true,
    })),
  };
}

export function normalizeProduct(p: any): PublicProduct {
  // A tea's year lives in the vintage box, never in its name (splitNameYear).
  // Teaware keeps its name as typed: it has no year box, and an antique's date
  // is part of what the piece is.
  const isTeaware = p.type === 'Teaware' || !!p.teaware_category;
  const keep = (name: string) => ({ name, year: p.year == null ? '' : String(p.year) });
  const product = isTeaware ? keep(p.product_name || '') : splitNameYear(p.product_name || '', p.year);
  const given = isTeaware ? keep(p.given_name || '') : splitNameYear(p.given_name || '', product.year);
  const liftedYear = given.year || product.year;
  const year = p.year != null && p.year !== ''
    ? p.year
    : liftedYear
      ? (/^\d{4}$/.test(liftedYear) ? Number(liftedYear) : liftedYear)
      : p.year;
  return {
    ...soldBy(p),
    id: p.id,
    // Undefined for rows created before the slug migration; links fall back
    // to the id, which the API still resolves.
    slug: p.slug || undefined,
    type: (p.type || 'Misc') as PublicProductType,
    form: p.form || undefined,
    pieceWeightG: p.piece_weight_g != null ? Number(p.piece_weight_g) : undefined,
    soldInWholeUnits: !!p.sold_in_whole_units,
    exactPackPriceUsd: typeof p.exact_pack_price_usd === 'number' && p.exact_pack_price_usd > 0
      ? p.exact_pack_price_usd : undefined,
    givenName: given.name,
    chineseName: p.chinese_name || '',
    productName: product.name,
    year,
    originCountry: p.origin_country || '',
    originRegion: p.origin_region || '',
    pricePerGramUSD: p.retail_price_per_gram_usd == null ? null : Number(p.retail_price_per_gram_usd),
    fixedRetailPriceUSD: p.fixed_retail_price_usd != null ? Number(p.fixed_retail_price_usd) : null,
    stockGrams: Number(p.stock_grams) || 0,
    ordersPaused: p.orders_paused === true || undefined,
    description: p.description || '',
    tastingNotes: Array.isArray(p.tasting_notes) ? p.tasting_notes : [],
    imageUrl: p.image_url || '',
    additionalImages: Array.isArray(p.additional_images) ? p.additional_images : [],
    status: p.status || 'Active',
    isPersonal: !!p.is_personal,
    canReorder: !!p.can_reorder,
    isFeatured: !!p.is_featured,
    // Position in the shop-published collection, lowest first; undefined when
    // the tea is in none. Lets one surface pick THE featured tea, not any of them.
    featuredPosition: p.featured_position == null ? undefined : Number(p.featured_position),
    isOneOfAKind: !p.can_reorder,
    isCurated: !!p.is_curated,
    lore: writtenProse(p.lore),
    showWisdom: p.show_wisdom == null ? true : !!p.show_wisdom,
    processingNotes: p.processing_notes || '',
    terroir: p.terroir || '',
    mood: p.mood || '',
    experience: p.experience || '',
    material: p.material || '',
    capacityMl: p.capacity_ml != null ? Number(p.capacity_ml) : undefined,
    teawareCategory: p.teaware_category || undefined,
    teawareDetails: isTeaware && p.teaware_details && typeof p.teaware_details === 'object' && !Array.isArray(p.teaware_details)
      ? p.teaware_details
      : undefined,
    quantityUnits: p.quantity_units != null ? Number(p.quantity_units) : undefined,
    tasting: p.tasting && typeof p.tasting === 'object' ? p.tasting : undefined,
    tastingSource:
      p.tasting_source === 'owner' || p.tasting_source === 'community' || p.tasting_source === 'source' || p.tasting_source === 'common'
        ? p.tasting_source
        : undefined,
    moodTags: Array.isArray(p.mood_tags) ? p.mood_tags : [],
    flavorTags: Array.isArray(p.flavor_tags) ? p.flavor_tags : [],
    cultivar: p.cultivar || null,
    plantKind: typeof p.plant_kind === 'string' ? p.plant_kind : null,
    plantAgeYears: typeof p.plant_age_years === 'number' && p.plant_age_years > 0 ? p.plant_age_years : null,
  };
}

/**
 * Converts a PublicProduct (from D1 API) to an InventoryItem shape
 * so existing shop components work without immediate refactoring.
 */
export function publicProductToInventoryItem(p: PublicProduct): InventoryItem {
  const isTea = p.type !== 'Teaware' && p.type !== 'Misc';
  const retail = p.fixedRetailPriceUSD ?? p.pricePerGramUSD;
  // A piece is priced at the whole dollar the shop shows and the order charges.
  const price = retail == null ? undefined : String(isTea ? retail : warePieceUsd(retail));
  return {
    ...(p.seller && { seller: p.seller, foundBy: p.foundBy, packs: p.packs }),
    id: p.id,
    ordersPaused: p.ordersPaused,
    slug: p.slug,
    category: isTea ? 'tea' : 'ware',
    type: p.type,
    form: p.form,
    pieceWeightG: p.pieceWeightG,
    soldInWholeUnits: p.soldInWholeUnits,
    exactPackPriceUsd: p.exactPackPriceUsd,
    name: p.givenName || p.productName,
    year: p.year ? String(p.year) : '',
    origin: [p.originRegion, p.originCountry].filter(Boolean).join(', '),
    variant: p.productName,
    // Teaware keeps its stock in whole pieces (quantity_units), not grams.
    stock_g: p.status === 'Sold Out' ? 0 : p.type === 'Teaware' ? (p.quantityUnits ?? p.stockGrams) : p.stockGrams,
    cost_price: '0',
    price_per_gram: isTea ? price : undefined,
    price_50g: !isTea ? price : undefined,
    // For teaware/misc, pricePerUnit is the same value as price_50g but with clearer semantics
    pricePerUnit: !isTea ? price : undefined,
    description: p.description,
    tags: p.tastingNotes,
    image: p.imageUrl,
    additionalImages: p.additionalImages,
    chineseName: p.chineseName,
    lore: p.lore,
    showWisdom: p.showWisdom,
    terroir: p.terroir,
    processingNotes: p.processingNotes,
    mood: p.mood,
    experience: p.experience,
    isFeatured: p.isFeatured,
    isOneOfAKind: p.isOneOfAKind,
    isCurated: p.isCurated,
    material: p.material,
    capacityMl: p.capacityMl,
    teawareDetails: p.teawareDetails,
    subcategory: p.teawareCategory || undefined,
    tasting: p.tasting,
    tastingSource: p.tastingSource,
    moodTags: p.moodTags,
    flavorTags: p.flavorTags,
    // Carried through so the wisdom band on the card and the page can resolve
    // the plant. Without this the column exists, the API returns it, and the
    // band still finds nothing, which is how it read before.
    cultivar: p.cultivar,
    plantKind: p.plantKind,
    plantAgeYears: p.plantAgeYears,
  };
}
