import { retailValueFor } from '../../lib/inventoryMetrics';
import { inventoryTeaType } from '../../../wisdom/vocabulary';
import { useMemo, useRef } from 'react';
import Fuse from 'fuse.js';
import type { Product } from '../../types';
import {
  DEFAULT_TEA_VIEWS,
  DEFAULT_TEAWARE_VIEWS,
  TEA_COLUMN_DEFS,
  TEAWARE_COLUMN_DEFS,
} from './config';
import { effectivePurpose, getTeaReadiness, isInventoryDraftReady, groupInventoryByLifecycle, inventoryMatchesFacetFilter, shouldApplyInventoryFacetFilter } from './domain';
import type { IncomingInventorySummary, InventoryFacetFilter, InventorySummaryStatus, InventoryWritingSummary, PersonalTastingSummary } from './domain';
import type { InventoryCategory, InventoryProductGroup, InventorySortDirection } from './types';
import type { SupplierOrder } from './supplierOrder';
import { kindGroup, onSide } from './stockSides';
import { isLowStock } from '../../../../shared/lowStock';

type UseInventoryProductsArgs = {
  localProducts: Product[];
  inventoryCategory: InventoryCategory;
  searchQuery: string;
  /** Rows a search finds by words the list's own row does not carry, such as a sample's trip. */
  alsoFound?: (product: Product, query: string) => boolean;
  filterType: string;
  draftTriage?: 'ready' | 'review' | '';
  teaTypeFilter?: string;
  tastingFilter?: InventoryFacetFilter | '';
  inventorySortConfig: { key: string; direction: InventorySortDirection }[];
  inventoryColumns: string[];
  inventoryGroupBy: string | null;
  /** The one supplier order the side bar and every tab share (supplierOrder.ts). */
  supplierOrder: SupplierOrder;
  priceMode: 'retail' | 'cost';
  /**
   * While edit mode is active, the visible row ORDER is frozen so an inline
   * rename (or any value edit that would change the sort) doesn't make the row
   * jump under the cursor, which previously read as "a new product appeared."
   * Filtering/search still run live; only the final sort step is pinned to the
   * order captured when edit mode turned on.
   */
  isEditMode: boolean;
  /** Batched or locally adapted personal journal state, keyed by product id. */
  personalTastingByProductId?: Readonly<Record<string, PersonalTastingSummary>>;
  /** Batched writing state. Description-only fallback is derived locally. */
  writingSummaryByProductId?: Readonly<Record<string, InventoryWritingSummary>>;
  /** Normalized receipt summary. Legacy product fields remain a fallback. */
  incomingByProductId?: Readonly<Record<string, IncomingInventorySummary>>;
  summaryStatus?: InventorySummaryStatus;
};

export function useInventoryProducts({
  localProducts,
  inventoryCategory,
  searchQuery,
  alsoFound,
  filterType,
  draftTriage = '',
  teaTypeFilter = '',
  tastingFilter = '',
  inventorySortConfig,
  inventoryColumns,
  inventoryGroupBy,
  supplierOrder,
  priceMode,
  isEditMode,
  personalTastingByProductId = {},
  writingSummaryByProductId = {},
  incomingByProductId = {},
  summaryStatus = 'ready',
}: UseInventoryProductsArgs) {
  // Frozen row order for edit mode. Captured (id → position) the first render
  // after edit mode turns on, cleared the moment it turns off. Items missing
  // from the snapshot (e.g. a product that just started matching the filter)
  // sort to the end, preserving their live relative order.
  const frozenOrderRef = useRef<Map<string, number> | null>(null);
  if (!isEditMode && frozenOrderRef.current) {
    frozenOrderRef.current = null;
  }
  // A search must use the rows for this render. Replacing an index in an
  // effect leaves the previous holdings in the memoized results after refresh.
  const searching = Boolean(searchQuery);
  const searchIndex = useMemo(() => searching ? new Fuse(localProducts, {
    keys: ['givenName', 'productName', 'chineseName', 'originRegion', 'vendor', 'material', 'teawareCategory'],
    threshold: 0.3,
    ignoreLocation: true,
  }) : null, [localProducts, searching]);

  const activeColumnDefs = useMemo(
    () => inventoryCategory === 'teaware' ? TEAWARE_COLUMN_DEFS : TEA_COLUMN_DEFS,
    [inventoryCategory]
  );

  const activeDefaultViews = useMemo(
    () => inventoryCategory === 'teaware' ? DEFAULT_TEAWARE_VIEWS : DEFAULT_TEA_VIEWS,
    [inventoryCategory]
  );

  const processedProducts = useMemo(() => {
    let result = localProducts;

    result = result.filter(p => onSide(p, inventoryCategory));

    if (searchIndex) {
      const found = searchIndex.search(searchQuery).map(r => r.item);
      const listed = new Set(found);
      if (alsoFound) found.push(...localProducts.filter(p => !listed.has(p) && alsoFound(p, searchQuery)));
      result = found.filter(p => onSide(p, inventoryCategory));
    }

    if (teaTypeFilter) result = result.filter(product => inventoryTeaType(product.type) === inventoryTeaType(teaTypeFilter));
    if (filterType !== 'Archived' && filterType !== 'All') {
      result = result.filter(p => p.status !== 'Archived');
    }

    if (filterType === 'Alerts') {
      result = result.filter(p => p.status === 'Draft' || isLowStock(p) || p.pricePerGramUSD === 0 || p.recheckStock);
    } else if (filterType === 'NeedsDevelopment') {
      result = result.filter(p => getTeaReadiness(p).state === 'not_ready');
    } else if (filterType === 'ToTaste') {
      result = result.filter(p => inventoryMatchesFacetFilter(
        p,
        'Untasted',
        personalTastingByProductId[p.id] ?? { count: 0 },
        writingSummaryByProductId[p.id] ?? { description: !!p.description.trim(), draftArticleCount: 0, publishedArticleCount: 0 },
      ));
    } else if (filterType === 'Reorder') {
      result = result.filter(p => p.canReorder && isLowStock(p));
    } else if (filterType === 'LowStock') {
      result = result.filter(p => isLowStock(p));
    } else if (filterType === 'MissingLocation') {
      result = result.filter(p => !p.inventoryLocation?.trim());
    } else if (filterType === 'NoCost') {
      // A typed 0 is a cost, and a price.
      result = result.filter(p => p.costAmount == null);
    } else if (filterType === 'NoPrice') {
      // Only what is for sale is asked a price.
      result = result.filter(p => effectivePurpose(p) === 'working' && p.fixedRetailPriceUSD == null && p.pricePerGramUSD == null);
    } else if (filterType === 'NoPhoto') {
      result = result.filter(p => !p.imageUrl?.trim());
    } else if (filterType === 'Drafts') {
      result = result.filter(p => p.status === 'Draft' && (!draftTriage
        || isInventoryDraftReady(p, incomingByProductId[p.id]) === (draftTriage === 'ready')));
    } else if (filterType === 'Unverified') {
      result = result.filter(p => !p.stockVerifiedAt);
    } else if (filterType === 'Unpublished') {
      result = result.filter(p => !p.isPublic);
    } else if (filterType === 'Samples') {
      result = result.filter(p => effectivePurpose(p) === 'sample');
    } else if (filterType === 'Personal') {
      result = result.filter(p => effectivePurpose(p) === 'personal');
    } else if (filterType === 'Working' || filterType === 'ForSale') {
      result = result.filter(p => effectivePurpose(p) === 'working');
    } else if (['Tasted', 'Untasted', 'HasWriting', 'NeedsWriting', 'HasProductTasting', 'NeedsProductTasting'].includes(filterType)) {
      const facetFilter = filterType as InventoryFacetFilter;
      if (shouldApplyInventoryFacetFilter(facetFilter, summaryStatus)) {
        result = result.filter(p => inventoryMatchesFacetFilter(
          p,
          facetFilter,
          personalTastingByProductId[p.id] ?? { count: 0 },
          writingSummaryByProductId[p.id] ?? { description: !!p.description.trim(), draftArticleCount: 0, publishedArticleCount: 0 },
        ));
      }
    } else if (filterType === 'Archived') {
      result = result.filter(p => p.status === 'Archived');
    } else if (filterType === 'SoldOut') {
      result = result.filter(p => p.status === 'Sold Out');
    } else if (filterType !== 'All') {
      result = result.filter(p => inventoryTeaType(p.type) === inventoryTeaType(filterType));
    }

    if (tastingFilter && shouldApplyInventoryFacetFilter(tastingFilter, summaryStatus)) {
      result = result.filter(product => inventoryMatchesFacetFilter(
        product,
        tastingFilter,
        personalTastingByProductId[product.id] ?? { count: 0 },
        writingSummaryByProductId[product.id] ?? { description: !!product.description.trim(), draftArticleCount: 0, publishedArticleCount: 0 },
      ));
    }

    const sorted = [...result].sort((a, b) => {
      for (const sort of inventorySortConfig) {
        const key = sort.key as keyof Product;
        if (key === 'type') {
          if (a.type === 'Teaware' && b.type !== 'Teaware') return 1;
          if (a.type !== 'Teaware' && b.type === 'Teaware') return -1;
        }
        const aVal = a[key];
        const bVal = b[key];
        if (aVal === bVal) continue;
        // Nothing written goes last, whichever way the column runs.
        if (aVal == null || aVal === '') return 1;
        if (bVal == null || bVal === '') return -1;
        const comparison = typeof aVal === 'number' && typeof bVal === 'number'
          ? aVal - bVal
          : String(aVal).localeCompare(String(bVal));
        const dir = sort.direction === 'asc' ? comparison : -comparison;
        if (dir !== 0) return dir;
      }
      // Equal teas read by name on every tab, wherever they were read from.
      return Number(!a.productName) - Number(!b.productName) || (a.productName ?? '').localeCompare(b.productName ?? '');
    });

    // Edit mode freeze: pin the visible order so an inline rename / value edit
    // doesn't re-sort the row out from under the cursor. Capture the snapshot on
    // the first edit-mode render, then sort every subsequent render by it.
    if (isEditMode) {
      if (!frozenOrderRef.current) {
        frozenOrderRef.current = new Map(sorted.map((p, i) => [p.id, i]));
        return sorted;
      }
      const frozen = frozenOrderRef.current;
      const END = Number.MAX_SAFE_INTEGER;
      return [...sorted].sort(
        (a, b) => (frozen.get(a.id) ?? END) - (frozen.get(b.id) ?? END)
      );
    }

    return sorted;
  }, [localProducts, searchIndex, searchQuery, alsoFound, filterType, draftTriage, teaTypeFilter, tastingFilter, inventorySortConfig, inventoryCategory, isEditMode, personalTastingByProductId, writingSummaryByProductId, incomingByProductId, summaryStatus]);

  const visibleCols = useMemo(() => activeColumnDefs.filter(col => {
    const isCostCol = col.key === 'costAmount' || col.key === 'costPerGramUSD';
    const isRetailCol = col.key === 'pricePerGramUSD';
    if (isCostCol) return priceMode === 'cost';
    if (isRetailCol) return priceMode === 'retail';
    return inventoryColumns.includes(col.key);
  }), [inventoryColumns, activeColumnDefs, priceMode]);

  const productIndexMap = useMemo(
    () => new Map(processedProducts.map((p, i) => [p.id, i])),
    [processedProducts]
  );

  // The supplier boxes hold still while editing too: a status changed inline
  // moves the published counts the order is read from.
  const heldOrder = useRef(supplierOrder);
  if (!isEditMode) heldOrder.current = supplierOrder;
  const boxOrder = heldOrder.current;

  const groupedProducts = useMemo(() => {
    if (filterType === 'Drafts') return null;
    if (inventoryGroupBy === 'none') return null;
    if (!inventoryGroupBy || inventoryGroupBy === 'stage') {
      return groupInventoryByLifecycle(processedProducts, incomingByProductId)
        .map<InventoryProductGroup>(group => ({
          key: group.stage,
          label: group.label,
          items: group.items,
          totalStock: group.totalStock,
          totalRetail: group.totalRetail,
          lifecycle: true,
        }));
    }
    const groups: Record<string, InventoryProductGroup> = {};
    const spellingByLower = new Map<string, string>();
    for (const p of processedProducts) {
      // Stock spine step 2: a null owner means the row is owned by the location
      // itself (house stock), not an individual seller, label it as such rather
      // than the generic "Unknown" bucket.
      const key = inventoryGroupBy === 'type' ? kindGroup(p) || 'Unknown' : inventoryGroupBy === 'ownerUserId'
        ? (p.ownerUserId ? `Seller · ${p.ownerUserId.slice(0, 8)}` : 'House stock')
        : String((p as unknown as Record<string, unknown>)[inventoryGroupBy] ?? '').trim() || 'Unknown';
      // Suppliers typed with different capitals are one supplier (as on the
      // 2026-10-08 phone list); the group keeps the first spelling it meets.
      // The key stays that spelling too, so folds saved in the address still match.
      const lower = key.toLowerCase();
      const groupKey = inventoryGroupBy === 'vendor' ? (spellingByLower.get(lower) ?? key) : key;
      if (inventoryGroupBy === 'vendor' && !spellingByLower.has(lower)) spellingByLower.set(lower, key);
      if (!groups[groupKey]) groups[groupKey] = { key: groupKey, label: key, items: [], totalStock: 0, totalRetail: 0, lifecycle: false };
      const group = groups[groupKey];
      group.items.push(p);
      const quantity = p.type === 'Teaware' ? Number(p.quantityUnits) || 0 : Number(p.stockGrams) || 0;
      group.totalStock += quantity;
      const retail = retailValueFor(p);
      group.totalRetail = group.totalRetail === null || retail === null ? null : group.totalRetail + retail;
    }
    // Teas with no supplier collect at the bottom under a name that says so,
    // so they never disappear from the supplier view.
    if (inventoryGroupBy === 'vendor' && groups.Unknown) groups.Unknown.label = 'Unknown supplier';
    const list = Object.values(groups);
    if (inventoryGroupBy === 'vendor') return boxOrder.sort(list, group => group.key);
    return list.sort((a, b) => Number(a.key === 'Unknown') - Number(b.key === 'Unknown'));
  }, [processedProducts, inventoryGroupBy, incomingByProductId, filterType, boxOrder]);

  const verificationStats = useMemo(() => {
    const categoryProducts = localProducts.filter(p => onSide(p, inventoryCategory));
    const countable = categoryProducts.filter(p => p.status !== 'Archived');
    const verified = countable.filter(p => !!p.stockVerifiedAt).length;
    return { total: countable.length, verified, remaining: countable.length - verified };
  }, [localProducts, inventoryCategory]);

  return {
    activeColumnDefs,
    activeDefaultViews,
    processedProducts,
    visibleCols,
    productIndexMap,
    groupedProducts,
    verificationStats,
  };
}
