import { useMemo } from 'react';
import { useProducts } from '../../admin/hooks/useAdminData';
import { effectivePurpose, type PurposeFields } from '../../admin/components/inventory/domain';

/**
 * Which list a supplier belongs in (Adrian, 2026-12-18): tea sellers and
 * teaware sellers are kept apart, so neither list clogs the other, and a
 * person whose teas sit only in his private cabinet is not a vendor at all
 * until he buys tea from them to sell.
 *
 * Worked out from what the shop holds from each supplier, never stored:
 * - `teaware`: they supplied a piece of teaware.
 * - `tea`: they supplied a tea that is not in the private cabinet.
 * - `cabinet`: they supplied tea, all of it private.
 * A tea or piece being sourced in Curate counts the same way (tea or teaware).
 * A supplier with nothing on the shelf or in Curate yet (a new card) is a tea
 * seller: tea is what the shop goes out to buy.
 * Someone who sells both shows in both lists.
 */
export type SupplierList = 'tea' | 'teaware';
export type SupplierKind = SupplierList | 'cabinet';

type LoosePurpose = { [K in keyof PurposeFields]?: PurposeFields[K] | null };

export interface SupplierKindProduct extends LoosePurpose {
  vendor?: string | null;
  vendorId?: string | null;
  type?: string | null;
  status?: string | null;
}

export interface SupplierRef { id?: string | null; name: string }

const nameKey = (name: string | null | undefined) => (name || '').trim().replace(/\s+/g, ' ').toLowerCase();

/** A product's own list: teaware, cabinet tea or shop tea. */
export function productSupplierKind(product: Pick<SupplierKindProduct, 'type' | keyof LoosePurpose>): SupplierKind {
  if (product.type === 'Teaware') return 'teaware';
  return effectivePurpose(product as PurposeFields) === 'personal' ? 'cabinet' : 'tea';
}

/** A tea or piece in Curate, as far as its seller's kind goes. */
export interface SupplierKindEntry { vendorId?: string | null; vendorName?: string | null; category?: string | null }

/** Reads every supplier's kinds from the shelf and Curate, once; ask it about any supplier. */
export function supplierKindReader(products: readonly SupplierKindProduct[], entries: readonly SupplierKindEntry[] = []) {
  const byId = new Map<string, Set<SupplierKind>>();
  const byName = new Map<string, Set<SupplierKind>>();
  const add = (map: Map<string, Set<SupplierKind>>, key: string, kind: SupplierKind) => {
    const kinds = map.get(key) ?? new Set<SupplierKind>();
    kinds.add(kind);
    map.set(key, kinds);
  };
  for (const product of products) {
    if (product.status === 'Archived') continue;
    const kind = productSupplierKind(product);
    if (product.vendorId) add(byId, product.vendorId, kind);
    const key = nameKey(product.vendor);
    if (key) add(byName, key, kind);
  }
  for (const entry of entries) {
    const kind: SupplierKind = entry.category === 'teaware' ? 'teaware' : 'tea';
    if (entry.vendorId) add(byId, entry.vendorId, kind);
    const key = nameKey(entry.vendorName);
    if (key) add(byName, key, kind);
  }
  return (supplier: SupplierRef): ReadonlySet<SupplierKind> => {
    const kinds = new Set<SupplierKind>();
    for (const kind of (supplier.id ? byId.get(supplier.id) : undefined) ?? []) kinds.add(kind);
    for (const kind of byName.get(nameKey(supplier.name)) ?? []) kinds.add(kind);
    return kinds;
  };
}

/** True when a supplier with these kinds belongs in this list. */
export function belongsInList(kinds: ReadonlySet<SupplierKind>, list: SupplierList, options?: { cabinet?: boolean }): boolean {
  if (kinds.has(list)) return true;
  if (list === 'tea' && options?.cabinet && kinds.has('cabinet')) return true;
  // Nothing on the shelf yet: a tea seller in waiting.
  return list === 'tea' && kinds.size === 0;
}

/** The list a supplier picker on this product should show. Private tea also shows the cabinet's people. */
export function pickerListFor(product: Pick<SupplierKindProduct, 'type' | keyof LoosePurpose> | null | undefined): { list: SupplierList; cabinet: boolean } {
  if (!product) return { list: 'tea', cabinet: false };
  const kind = productSupplierKind(product);
  return kind === 'teaware' ? { list: 'teaware', cabinet: false } : { list: 'tea', cabinet: kind === 'cabinet' };
}

/**
 * The shared filter: hand it the suppliers and the list, get back only those
 * that belong. Shares the products query every admin screen already holds;
 * Curate passes its teas and pieces as `entries`.
 */
export function useSupplierKinds(options?: { enabled?: boolean; entries?: readonly SupplierKindEntry[] }) {
  const { data: products } = useProducts({ enabled: options?.enabled });
  const entries = options?.entries;
  return useMemo(() => {
    const kindsOf = supplierKindReader(products ?? [], entries);
    const ready = !!products;
    return {
      kindsOf,
      /** Until the shelf has loaded every supplier is shown, so a picker is never empty. */
      filter: <T extends SupplierRef>(suppliers: readonly T[], list: SupplierList, opts?: { cabinet?: boolean; keep?: string | null }): T[] => {
        if (!ready) return [...suppliers];
        const keep = nameKey(opts?.keep);
        return suppliers.filter(s => (keep && nameKey(s.name) === keep) || belongsInList(kindsOf(s), list, opts));
      },
    };
  }, [products, entries]);
}

/**
 * The suppliers on one side of Stock, most stock first: Tea lists who supplied
 * shop tea, Wares who supplied teaware, the Private view the cabinet's people.
 */
export function supplierSuggestions(products: readonly SupplierKindProduct[], side: SupplierKind): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const product of products) {
    const name = product.vendor?.trim();
    if (!name || product.status === 'Archived' || productSupplierKind(product) !== side) continue;
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}
