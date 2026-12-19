import type { InventoryItem } from '../../types';

// The plain parts of a tea on a private link: what it is, and the shop card's
// item built from it. Kept apart from linkTea.tsx so a page that only needs the
// item (the home page's Your teas row) does not pull the whole Wisdom Base
// writing into the first download.

export interface LinkTeaSource {
  productId?: string | null;
  name?: string | null;
  type?: string | null;
  form?: string | null;
  originRegion?: string | null;
  originCountry?: string | null;
}

/** The shop card's written fields, as a link's worker route sends them (publicLinkTea.ts). */
export interface LinkTeaDetailFields {
  description?: string | null;
  images?: string[];
  lore?: string | null;
  terroir?: string | null;
  processing_notes?: string | null;
  mood?: string | null;
  experience?: string | null;
  cultivar?: string | null;
  /** JSON, scores already removed by the worker. */
  tasting?: string | null;
  variant_name?: string | null;
}

/**
 * The tea as the shop's own card reads it, so a link opens the shop's card
 * (AlcoveCard) and not a second drawing of the same tea.
 */
export function linkTeaInventoryItem(source: LinkTeaSource & LinkTeaDetailFields & {
  chineseName?: string | null;
  year?: number | string | null;
  image?: string | null;
  pricePerGramUsd?: number | null;
  soldOut?: boolean;
}): InventoryItem {
  const images = source.images?.length ? source.images : source.image ? [source.image] : [];
  let tasting: InventoryItem['tasting'];
  try { tasting = source.tasting ? JSON.parse(source.tasting) : undefined; } catch { tasting = undefined; }
  const isWare = source.type === 'Teaware';
  return {
    id: source.productId ?? '',
    category: isWare ? 'ware' : 'tea',
    type: source.type ?? '',
    form: source.form ?? undefined,
    name: source.name ?? 'Tea',
    variant: source.variant_name ?? source.name ?? '',
    year: source.year != null ? String(source.year) : '',
    origin: [source.originRegion, source.originCountry].filter(Boolean).join(', '),
    stock_g: source.soldOut ? 0 : 1000,
    cost_price: '',
    price_per_gram: source.pricePerGramUsd != null ? String(source.pricePerGramUsd) : undefined,
    description: source.description ?? '',
    tags: [],
    image: images[0] ?? '',
    additionalImages: images.slice(1),
    chineseName: source.chineseName ?? undefined,
    cultivar: source.cultivar ?? null,
    lore: source.lore ?? undefined,
    terroir: source.terroir ?? undefined,
    processingNotes: source.processing_notes ?? undefined,
    mood: source.mood ?? undefined,
    experience: source.experience ?? undefined,
    tasting,
  } as InventoryItem;
}
