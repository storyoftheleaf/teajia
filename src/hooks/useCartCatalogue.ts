import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { InventoryItem } from '../types';
import { usePublicProducts } from './usePublicProducts';
import { fetchStoreProducts } from '../lib/storefrontApi';
import { publicProductToInventoryItem } from '../lib/adapters';
import { DEFAULT_PUBLIC_STORE_SLUG } from '../lib/publicProductNavigation';

/** Older than this when the order opens, and the catalogue is read again. */
const FRESH_MS = 60_000;

/**
 * The catalogue of the store an order belongs to, read fresh when the order
 * opens, so its lines can be priced as the shop prices them now.
 *
 * The same two reads the shop itself makes (same query keys), so an open shop
 * page and the order share one copy. `undefined` until a read made for this
 * opening has landed: a line is never repriced from a stale list.
 */
export function useCartCatalogue(storeSlug: string, isOpen: boolean): InventoryItem[] | undefined {
  const isDefault = storeSlug === DEFAULT_PUBLIC_STORE_SLUG;
  const defaultQuery = usePublicProducts(isOpen && isDefault);
  const storeQuery = useQuery<InventoryItem[]>({
    queryKey: ['storefront', 'products', storeSlug],
    queryFn: () => fetchStoreProducts(storeSlug),
    enabled: isOpen && !isDefault && !!storeSlug,
    staleTime: 1000 * 60 * 5,
  });
  const query = isDefault ? defaultQuery : storeQuery;
  const { refetch, dataUpdatedAt, isFetching } = query;

  useEffect(() => {
    if (isOpen && dataUpdatedAt > 0 && Date.now() - dataUpdatedAt > FRESH_MS) void refetch();
    // Only the opening asks; a read landing must not ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, storeSlug]);

  const fresh = isOpen && !isFetching && dataUpdatedAt > 0 && Date.now() - dataUpdatedAt <= FRESH_MS;
  const defaultData = defaultQuery.data;
  const storeData = storeQuery.data;
  return useMemo(() => {
    if (!fresh) return undefined;
    return isDefault ? defaultData?.map(publicProductToInventoryItem) : storeData;
  }, [fresh, isDefault, defaultData, storeData]);
}
