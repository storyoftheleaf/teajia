import type { PublicProduct, InventoryItem } from '../types';
import { warePieceUsd } from './teaPricing';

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
