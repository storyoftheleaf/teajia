import { useMemo } from 'react';
import { usePublicProducts } from '../../hooks/usePublicProducts';
import { publicProductToInventoryItem } from '../../lib/adapters';
import { nameWords } from '../../components/shop/productDetailFields';
import { resolveLineage, resolveRecord } from '../../wisdom/productIdentity';
import type { PublicProduct } from '../../types';

export type TeaRecordKind = 'cultivar' | 'mark' | 'style';

/**
 * Whether a shop tea stands on a Wisdom record, read the same way the tea's own
 * page reads it (the facts box and the pop-up card), so the tea links to the
 * record and the record links back to the same teas.
 */
export function teaIsOfRecord(product: PublicProduct, kind: TeaRecordKind, id: string): boolean {
  const item = publicProductToInventoryItem(product);
  if (item.category !== 'tea') return false;
  if (kind === 'cultivar') return plantsOfTea(product).includes(id);
  return resolveRecord(item)[kind]?.id === id;
}

/** The plants a shop tea is made from, as its own page reads them. */
export function plantsOfTea(product: PublicProduct): string[] {
  const item = publicProductToInventoryItem(product);
  if (item.category !== 'tea') return [];
  const ids = [resolveLineage(item).cultivar?.id, ...nameWords(item).map(word => word.cultivar?.id)];
  return [...new Set(ids.filter((value): value is string => Boolean(value)))];
}

/** The public shop's teas made from a plant, under a mark or in a style, for `ReferenceTeas`. */
export function useTeasOfRecord(kind: TeaRecordKind, id: string | undefined): PublicProduct[] {
  const { data: products } = usePublicProducts();
  return useMemo(
    () => (id && products ? products.filter(product => teaIsOfRecord(product, kind, id)) : []),
    [products, kind, id],
  );
}
