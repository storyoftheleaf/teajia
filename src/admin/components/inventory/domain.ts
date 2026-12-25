import { hasProductName, isIncomingOnly, needsPublicationReview, publicationRefusal } from '../../../lib/productPublication';
import { retailValueFor } from '../../lib/inventoryMetrics';
import type { InventoryPurpose, Product } from '../../types';
import { isStoredTeaType } from '../../../wisdom/vocabulary';
import { isLowStock } from '../../../../shared/lowStock';
import { effectivePurpose } from '../../../../shared/inventoryPurpose';

export type TeaReadinessMissing =
  | 'description'
  | 'retail_price'
  | 'classification'
  | 'stock_amount';

export type TeaReadiness = {
  state: 'ready' | 'not_ready' | 'not_applicable';
  missing: TeaReadinessMissing[];
};

export type PurposeFields = Pick<Product, 'inventoryPurpose' | 'isSample' | 'isPersonal'>;

export { effectivePurpose };

/** A product can be offered in the picker only if it belongs on an invoice.
 * The sales API still determines the permitted quantity and price at save. */
export function isInvoiceProduct(product: Product): boolean {
  return product.status === 'Active' && effectivePurpose(product) !== 'personal'
    && (isStoredTeaType(product.type) || product.type === 'Teaware');
}

/** Identifies legacy ambiguity or a failed dual-write without changing the effective value. */
export function legacyPurposeConflict(product: PurposeFields): boolean {
  if (product.isSample && product.isPersonal) return true;
  if (!product.inventoryPurpose) return false;

  const legacyPurpose: InventoryPurpose = product.isSample
    ? 'sample'
    : product.isPersonal
      ? 'personal'
      : 'working';
  return legacyPurpose !== product.inventoryPurpose;
}

function hasPositiveRetail(product: Pick<Product, 'fixedRetailPriceUSD' | 'pricePerGramUSD'>): boolean {
  const effectiveRetail = product.fixedRetailPriceUSD ?? product.pricePerGramUSD;
  return effectiveRetail !== null && Number.isFinite(effectiveRetail) && effectiveRetail > 0;
}

export function getTeaReadiness(product: Product): TeaReadiness {
  if (product.type === 'Teaware' || effectivePurpose(product) !== 'working') {
    return { state: 'not_applicable', missing: [] };
  }

  const missing = missingListingFacts(product);
  return missing.length > 0
    ? { state: 'not_ready', missing }
    : { state: 'ready', missing };
}

function inventoryPublicationFacts(product: Product) {
  return {
    givenName: product.givenName,
    supplierName: product.productName,
    type: product.type,
    retailPrice: product.fixedRetailPriceUSD ?? product.pricePerGramUSD,
    onHand: product.type === 'Teaware' ? product.quantityUnits : product.stockGrams,
    stockKnownAt: product.stockKnownAt,
  };
}

/**
 * What keeps a tea out of the public shop, as the server judges it
 * (worker/src/productPublication.ts): a tea, unlike teaware, must also have been
 * counted by hand.
 */
export function shopPublicationRefusal(product: Product, incoming = legacyIncomingSummary(product)) {
  return publicationRefusal({
    ...inventoryPublicationFacts(product),
    ...(product.type === 'Teaware' ? {} : { countedAt: product.stockVerifiedAt }),
  }, incoming.hasOpenIncoming ? incoming.remainingQuantity : 0);
}

export type EffectivePublication = {
  state: 'published' | 'hidden';
  operatorGate: boolean;
  locationGate: boolean;
};

export function getEffectivePublication(
  product: Pick<Product, 'isPublic' | 'shownInShop' | 'status'>,
): EffectivePublication {
  return {
    state: product.status === 'Active' && product.isPublic && product.shownInShop ? 'published' : 'hidden',
    operatorGate: product.isPublic,
    locationGate: product.shownInShop,
  };
}

export type InventoryStage =
  | 'published'
  | 'ready_private'
  | 'incoming'
  | 'needs_preparation'
  | 'archived';

export const INVENTORY_STAGE_ORDER: readonly InventoryStage[] = [
  'published',
  'ready_private',
  'incoming',
  'needs_preparation',
  'archived',
];

export const INVENTORY_STAGE_LABELS: Record<InventoryStage, string> = {
  published: 'Published',
  ready_private: 'Ready, private',
  incoming: 'Incoming',
  needs_preparation: 'Needs preparation',
  archived: 'Archived',
};

export type IncomingInventorySummary = {
  hasOpenIncoming: boolean;
  remainingQuantity: number;
};

export type PersonalTastingSummary = {
  count: number;
  latestEntryId?: string | null;
};

export function getPersonalTastingAction(summary: PersonalTastingSummary): 'Record tasting' | 'Continue tasting' {
  return summary.count > 0 ? 'Continue tasting' : 'Record tasting';
}

export function buildPersonalJournalHref(productId: string, summary: PersonalTastingSummary): string {
  const base = `/account/journal?tea=${encodeURIComponent(productId)}`;
  return summary.latestEntryId ? `${base}&entry=${encodeURIComponent(summary.latestEntryId)}` : base;
}

export type InventorySummaryStatus = 'loading' | 'ready' | 'stale' | 'error';

export function inventorySummaryStatusMessage(status: InventorySummaryStatus): string | null {
  if (status === 'loading') return 'Refreshing tasting, writing, and incoming status…';
  if (status === 'stale') return 'Showing the last available tasting and writing status. Refresh to try again.';
  if (status === 'error') return 'Tasting and writing status is unavailable. Inventory values are still shown.';
  return null;
}

/**
 * Status to show when a summaries fetch starts. Only a fetch with nothing
 * usable cached (first load, or a different account) reads as 'loading'; a
 * refetch behind a good cache keeps the status it had, so a save does not block
 * publishing or flash the banner.
 */
export function summaryStatusOnRefetch(
  current: InventorySummaryStatus,
  hasCachedRows: boolean,
  accountChanged: boolean,
): InventorySummaryStatus {
  if (accountChanged || !hasCachedRows) return 'loading';
  return current === 'loading' ? 'ready' : current;
}

export function shouldApplyInventoryFacetFilter(filter: InventoryFacetFilter, status: InventorySummaryStatus): boolean {
  if (status === 'ready' || status === 'stale') return true;
  return !['Tasted', 'Untasted', 'HasWriting', 'NeedsWriting', 'HasProductTasting', 'NeedsProductTasting'].includes(filter);
}

export type InventoryWritingSummary = {
  description: boolean;
  draftArticleCount: number;
  publishedArticleCount: number;
};

export type InventoryWritingState =
  | 'none'
  | 'description'
  | 'draft_article'
  | 'published_article';

export type InventorySummaryRow = {
  product_id: string;
  incoming_quantity: number;
  has_open_incoming: boolean;
  writing_count: number;
  published_writing_count: number;
  has_writing: boolean;
  personal_tasting_count: number;
  personally_tasted: boolean;
  latest_tasting_entry_id?: string | null;
};

export type InventorySummaryAdapter = {
  incomingByProductId: Record<string, IncomingInventorySummary>;
  personalTastingByProductId: Record<string, PersonalTastingSummary>;
  writingByProductId: Record<string, InventoryWritingSummary>;
};

export function adaptInventorySummaryRows(
  rows: InventorySummaryRow[],
  products: Product[],
): InventorySummaryAdapter {
  const productsById = new Map(products.map(product => [product.id, product]));
  const adapted: InventorySummaryAdapter = {
    incomingByProductId: {},
    personalTastingByProductId: {},
    writingByProductId: {},
  };

  for (const row of rows) {
    const linkedWritingCount = Math.max(0, Number(row.writing_count) || 0);
    const publishedWritingCount = Math.min(
      linkedWritingCount,
      Math.max(0, Number(row.published_writing_count) || 0),
    );
    const product = productsById.get(row.product_id);
    adapted.incomingByProductId[row.product_id] = {
      hasOpenIncoming: row.has_open_incoming === true,
      remainingQuantity: Math.max(0, Number(row.incoming_quantity) || 0),
    };
    adapted.personalTastingByProductId[row.product_id] = {
      count: Math.max(0, Number(row.personal_tasting_count) || (row.personally_tasted ? 1 : 0)),
      ...(row.latest_tasting_entry_id ? { latestEntryId: row.latest_tasting_entry_id } : {}),
    };
    adapted.writingByProductId[row.product_id] = {
      description: !!product?.description.trim() || (row.has_writing && linkedWritingCount === 0),
      draftArticleCount: linkedWritingCount - publishedWritingCount,
      publishedArticleCount: publishedWritingCount,
    };
  }

  return adapted;
}

export type InventoryFacets = {
  personallyTasted: boolean;
  personalTastingCount: number;
  personalTastingEntryId: string | null;
  productTastingProfilePresent: boolean;
  productDescriptionPresent: boolean;
  writingState: InventoryWritingState;
  incomingReplenishment: boolean;
  lowStock: boolean;
  soldOut: boolean;
  missingReadinessInformation: TeaReadinessMissing[];
  effectivePublication: EffectivePublication;
};

function legacyIncomingSummary(product: Product): IncomingInventorySummary {
  const remainingQuantity = Number(product.inTransitGrams) || 0;
  return {
    hasOpenIncoming: product.inTransit === true,
    remainingQuantity: product.inTransit ? Math.max(1, remainingQuantity) : 0,
  };
}

function inventoryPublicationRefusal(product: Product, incoming = legacyIncomingSummary(product)) {
  return publicationRefusal(inventoryPublicationFacts(product), incoming.hasOpenIncoming ? incoming.remainingQuantity : 0);
}

export function isInventoryDraftReady(product: Product, incoming?: IncomingInventorySummary): boolean {
  return !inventoryPublicationRefusal(product, incoming);
}

/** The facts a shop listing still lacks, for a tea or a piece. Readiness asks it of teas for sale alone. */
export function missingListingFacts(product: Product): TeaReadinessMissing[] {
  const missing: TeaReadinessMissing[] = [];
  if (!product.description.trim()) missing.push('description');
  if (!hasPositiveRetail(product)) missing.push('retail_price');
  if (product.type === 'Misc' || product.type === 'MISSING_TYPE') missing.push('classification');
  if (!product.stockKnownAt || !Number.isFinite(product.type === 'Teaware' ? product.quantityUnits : product.stockGrams)) missing.push('stock_amount');
  return missing;
}

/** The ledger tracks fractional grams. Round display noise only, after adding the holdings. */
export const stockQuantityLabel = (value: number): string => value.toLocaleString('en-US', { maximumFractionDigits: 6 });

export function onHandQuantity(product: Product): number {
  return product.type === 'Teaware'
    ? Number(product.quantityUnits) || 0
    : Number(product.stockGrams) || 0;
}

/** Nothing on the shelf: units for teaware, grams for tea. */
export function isOutOfStock(product: Product): boolean {
  return onHandQuantity(product) <= 0;
}

/**
 * Places a record into one exclusive operational stage. Incoming summaries are
 * supplied by the batched inventory endpoint when available. Legacy fields keep
 * the classification useful while that endpoint is rolling out.
 */
export function deriveInventoryStage(
  product: Product,
  incomingSummary: IncomingInventorySummary = legacyIncomingSummary(product),
): InventoryStage {
  if (product.status === 'Archived' || product.status === 'Sold Out') return 'archived';
  if (getEffectivePublication(product).state === 'published') return 'published';
  if (isIncomingOnly(onHandQuantity(product), incomingSummary.hasOpenIncoming ? incomingSummary.remainingQuantity : 0)) {
    return 'incoming';
  }
  if (isInventoryDraftReady(product, incomingSummary)) return 'ready_private';
  return 'needs_preparation';
}

export function isInventorySelectionPublishable(
  products: readonly Product[],
  incomingByProductId: Readonly<Record<string, IncomingInventorySummary>>,
  summaryStatus: InventorySummaryStatus,
): boolean {
  return products.some(product => !inventoryPublicationProblem(
    product, 'isPublic', true, incomingByProductId, summaryStatus,
  ));
}

export function inventoryPublicationProblem(
  product: Product,
  field: keyof Product,
  nextValue: unknown,
  incomingByProductId: Readonly<Record<string, IncomingInventorySummary>>,
  summaryStatus: InventorySummaryStatus,
): string | null {
  if (field !== 'isPublic' && field !== 'shownInShop' && field !== 'status') return null;
  const patch = field === 'status' ? { status: nextValue } : { [field]: nextValue === true };
  if (!needsPublicationReview(product, patch)) return null;
  if (summaryStatus !== 'ready') return 'Arrival status must be ready before publication';
  const incoming = incomingByProductId[product.id] ?? legacyIncomingSummary(product);
  const refusal = inventoryPublicationRefusal(product, incoming);
  const displayWhileAwaitingCount = product.ordersPaused && field === 'shownInShop' && nextValue === true
    && product.status === 'Active' && product.isPublic && !product.shownInShop
    && (!incoming.hasOpenIncoming || incoming.remainingQuantity === 0)
    && refusal?.code === 'product_publication_incomplete'
    && 'missing' in refusal.details && refusal.details.missing.length === 1 && refusal.details.missing[0] === 'stock';
  return displayWhileAwaitingCount ? null : refusal?.error ?? null;
}

export function isInventoryPublicationGateChangeAllowed(
  product: Product,
  field: keyof Product,
  nextValue: unknown,
  incomingByProductId: Readonly<Record<string, IncomingInventorySummary>>,
  summaryStatus: InventorySummaryStatus,
): boolean {
  return !inventoryPublicationProblem(product, field, nextValue, incomingByProductId, summaryStatus);
}

export function deriveInventoryFacets(
  product: Product,
  personalTasting: PersonalTastingSummary = { count: 0 },
  writing: InventoryWritingSummary = {
    description: product.description.trim().length > 0,
    draftArticleCount: 0,
    publishedArticleCount: 0,
  },
  incomingSummary: IncomingInventorySummary = legacyIncomingSummary(product),
): InventoryFacets {
  const writingState: InventoryWritingState = writing.publishedArticleCount > 0
    ? 'published_article'
    : writing.draftArticleCount > 0
      ? 'draft_article'
      : writing.description
        ? 'description'
        : 'none';
  const quantity = onHandQuantity(product);
  const readiness = getTeaReadiness(product);
  const hasProductTasting = product.tastingSource === 'owner'
    && !!(product.tasting && Object.keys(product.tasting).length > 0);

  return {
    personallyTasted: personalTasting.count > 0,
    personalTastingCount: Math.max(0, personalTasting.count),
    personalTastingEntryId: personalTasting.latestEntryId ?? null,
    productTastingProfilePresent: hasProductTasting,
    productDescriptionPresent: writing.description,
    writingState,
    incomingReplenishment: quantity > 0 && incomingSummary.hasOpenIncoming && incomingSummary.remainingQuantity > 0,
    lowStock: isLowStock(product),
    soldOut: product.status === 'Sold Out',
    missingReadinessInformation: readiness.missing,
    effectivePublication: getEffectivePublication(product),
  };
}

export type InventoryFacetFilter =
  | 'Tasted'
  | 'Untasted'
  | 'HasWriting'
  | 'NeedsWriting'
  | 'HasProductTasting'
  | 'NeedsProductTasting';

export function inventoryMatchesFacetFilter(
  product: Product,
  filter: InventoryFacetFilter,
  personalTasting: PersonalTastingSummary,
  writing: InventoryWritingSummary,
): boolean {
  const facets = deriveInventoryFacets(product, personalTasting, writing);
  switch (filter) {
    case 'Tasted': return facets.personallyTasted;
    case 'Untasted': return !facets.personallyTasted;
    case 'HasWriting': return facets.writingState !== 'none';
    case 'NeedsWriting': return facets.writingState === 'none';
    case 'HasProductTasting': return facets.productTastingProfilePresent;
    case 'NeedsProductTasting': return !facets.productTastingProfilePresent;
  }
}

export type InventoryLifecycleGroup = {
  stage: InventoryStage;
  label: string;
  items: Product[];
  totalStock: number;
  totalRetail: number | null;
};

/**
 * What a tea in Needs preparation is waiting for, so Adrian can do one kind
 * of job at a time: every cost, then every bag weight, then every count.
 * One tea sits under one need, the first in this order; the price comes from
 * cost and bag weight, so those lead. A blank cost is a need, a typed 0 is not.
 */
export type PreparationNeed = 'cost' | 'weight' | 'count' | 'name' | 'type' | 'other';

export const PREPARATION_NEED_ORDER: readonly PreparationNeed[] = ['cost', 'weight', 'count', 'name', 'type', 'other'];

export const PREPARATION_NEED_LABELS: Record<PreparationNeed, string> = {
  cost: 'Needs a cost',
  weight: 'Needs a bag weight',
  count: 'Needs a count',
  name: 'Needs a name',
  type: 'Needs a type',
  other: 'Needs another detail',
};

function lacksCount(product: Product): boolean {
  const onHand = product.type === 'Teaware' ? product.quantityUnits : product.stockGrams;
  return !product.stockKnownAt || typeof onHand !== 'number' || !Number.isFinite(onHand) || onHand < 0;
}

export function preparationNeed(product: Product): PreparationNeed {
  if (product.type !== 'Teaware') {
    if (product.costAmount == null) return 'cost';
    if (!(Number(product.quantityPurchased) > 0)) return 'weight';
  }
  if (lacksCount(product)) return 'count';
  if (!hasProductName(product.givenName) && !hasProductName(product.productName)) return 'name';
  if (!product.type || product.type === 'Misc' || product.type === 'MISSING_TYPE') return 'type';
  return 'other';
}

/**
 * The heading each run of a Needs preparation list opens with, keyed by the
 * id of the run's first tea. `alsoCount` says every tea in a cost, weight,
 * name or type run still needs counting too, so the count batch is not a surprise.
 */
export function preparationHeadings(items: readonly Product[]): Map<string, { need: PreparationNeed; label: string; count: number; alsoCount: boolean }> {
  const headings = new Map<string, { need: PreparationNeed; label: string; count: number; alsoCount: boolean }>();
  let current: { need: PreparationNeed; label: string; count: number; alsoCount: boolean } | null = null;
  for (const product of items) {
    const need = preparationNeed(product);
    if (!current || current.need !== need) {
      current = { need, label: PREPARATION_NEED_LABELS[need], count: 0, alsoCount: need !== 'count' };
      headings.set(product.id, current);
    }
    current.count += 1;
    if (!lacksCount(product)) current.alsoCount = false;
  }
  return headings;
}

/** "Needs a cost · 4 teas · each needs a count too". */
export function preparationHeadingText(heading: { label: string; count: number; alsoCount: boolean }): string {
  const teas = `${heading.count} ${heading.count === 1 ? 'tea' : 'teas'}`;
  const extra = heading.alsoCount ? (heading.count === 1 ? ' · needs a count too' : ' · each needs a count too') : '';
  return `${heading.label} · ${teas}${extra}`;
}

export function groupInventoryByLifecycle(
  products: Product[],
  incomingByProductId: Readonly<Record<string, IncomingInventorySummary>> = {},
): InventoryLifecycleGroup[] {
  const groups = new Map(INVENTORY_STAGE_ORDER.map(stage => [stage, [] as Product[]]));
  for (const product of products) {
    groups.get(deriveInventoryStage(product, incomingByProductId[product.id]))?.push(product);
  }

  return INVENTORY_STAGE_ORDER.map(stage => {
    const staged = groups.get(stage) ?? [];
    // Stable: inside each need the chosen sort order still holds.
    const items = stage === 'needs_preparation'
      ? staged.map((product, index) => ({ product, index, rank: PREPARATION_NEED_ORDER.indexOf(preparationNeed(product)) }))
        .sort((a, b) => a.rank - b.rank || a.index - b.index).map(entry => entry.product)
      : staged;
    return {
      stage,
      label: INVENTORY_STAGE_LABELS[stage],
      items,
      totalStock: items.reduce((sum, product) => sum + onHandQuantity(product), 0),
      totalRetail: items.reduce<number | null>((sum, product) => {
        const value = retailValueFor(product);
        return sum === null || value === null ? null : sum + value;
      }, 0),
    };
  });
}

export type MovementReason =
  | 'receipt'
  | 'sale'
  | 'sample_use'
  | 'gift'
  | 'waste'
  | 'transfer'
  | 'recount'
  | 'return';

export type MovementDirection = 'increase' | 'decrease' | 'set';

export const MOVEMENT_REASON_LABELS: Record<MovementReason, string> = {
  receipt: 'Receipt',
  sale: 'Sale',
  sample_use: 'Sample use',
  gift: 'Gift',
  waste: 'Waste',
  transfer: 'Transfer',
  recount: 'Recount / correction',
  return: 'Return',
};

const MOVEMENT_DIRECTIONS: Record<MovementReason, readonly MovementDirection[]> = {
  receipt: ['increase'],
  sale: ['decrease'],
  sample_use: ['decrease'],
  gift: ['decrease'],
  waste: ['decrease'],
  transfer: ['increase', 'decrease'],
  recount: ['set'],
  return: ['increase'],
};

export function isMovementDirectionValid(
  reason: MovementReason,
  direction: MovementDirection,
): boolean {
  return MOVEMENT_DIRECTIONS[reason].includes(direction);
}
