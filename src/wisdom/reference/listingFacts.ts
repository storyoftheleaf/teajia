// Recorded product facts for the Tea Wisdom listing resolver.
// Contract: docs/_notes/tea-wisdom-claims.md, "What a listing may match on".
import type { ListingFacts } from './claims';
import { namedTeaIdForLot } from './namedTeaLots';
import { normalizedWords } from './catalogue';
import { normalizeTeaForm, normalizeTeaType } from '../vocabulary';
import { teaPlacement } from './teaPlacement';

/**
 * The only product fields a listing may match on. No product row carries a
 * grade, and the shop listing never reads one from a name or description.
 * The composer alone passes a grade, read from a grade word in the name that
 * has a grade page (teaMatching.ts `gradeIdFor`).
 */
export interface ListingFactsSource {
  id?: string | null;
  type?: string | null;
  form?: string | null;
  /** Comma-separated recorded origin, e.g. "Mengsong, Menghai, Yunnan". */
  originRegion?: string | null;
  /** The product's own name. Corroborates a recorded place, never supplies one. */
  name?: string | null;
  /** Its Chinese name: read with the name only to place the tea (teaPlacement.ts). */
  chineseName?: string | null;
  /** The recorded cultivar ("Jilong Kan (鸡笼刊), Zhi Lan Xiang aroma type"). Its words count with the name's. */
  cultivar?: string | null;
  /** Explicit leaf_grade page id. Fixtures and the composer only. */
  grade?: string | null;
}

function words(value: string | null | undefined): string[] {
  return normalizedWords(value ?? '').split(' ').filter(Boolean);
}

export function listingFacts(product: ListingFactsSource): ListingFacts {
  const form = normalizeTeaForm(product.form) ?? undefined;
  const namedTeaId = product.id ? namedTeaIdForLot(product.id) : undefined;
  // The record's type counts only when the name agrees: Ya Bao on the White shelf is not a white tea.
  const placement = teaPlacement([product.name, product.chineseName], normalizeTeaType(product.type) ?? undefined, { namedTeaId });
  const type = placement.type;
  const grade = product.grade?.trim() || undefined;
  const originParts = (product.originRegion ?? '')
    .split(',')
    .map(part => normalizedWords(part))
    .filter(Boolean);
  return {
    ...(namedTeaId ? { namedTeaId } : {}),
    ...(type ? { type } : {}),
    ...(placement.ownClass ? { ownClass: placement.ownClass.id } : {}),
    ...(placement.conflict ? { classConflict: placement.conflict.id } : {}),
    ...(grade ? { grade } : {}),
    originParts,
    nameTokens: [...new Set([...words(product.name), ...words(product.cultivar)])],
    ...(form ? { form } : {}),
  };
}

/** From the public API shape: `originRegion` is the region field alone. */
export function listingFactsFromPublicProduct(product: {
  id?: string | null;
  type?: string | null;
  form?: string | null;
  originRegion?: string | null;
  productName?: string | null;
  chineseName?: string | null;
}): ListingFacts {
  return listingFacts({
    id: product.id,
    type: product.type,
    form: product.form,
    originRegion: product.originRegion,
    name: product.productName,
    chineseName: product.chineseName,
  });
}

/**
 * From the shop's InventoryItem. Its `origin` is region and country joined,
 * so the country arrives as one extra whole part ("china"); whole-part
 * matching is unaffected. Never sets a grade.
 */
export function listingFactsFromInventoryItem(item: {
  id?: string | null;
  type?: string | null;
  form?: string | null;
  origin?: string | null;
  variant?: string | null;
  name?: string | null;
  chineseName?: string | null;
}): ListingFacts {
  return listingFacts({
    id: item.id,
    type: item.type,
    form: item.form,
    originRegion: item.origin,
    name: item.variant || item.name,
    chineseName: item.chineseName,
  });
}
