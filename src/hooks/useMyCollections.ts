import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAppStore } from '../lib/store';
import type { SavedCollectionRow } from '../types';

export const MY_COLLECTIONS_KEY = ['my-collections'] as const;

/**
 * The signed-in person's collection shelf (made, saved and received), newest
 * first. A guest has none, and nothing is asked of the server for them.
 */
export const useMyCollections = (): SavedCollectionRow[] => {
  const signedIn = useAppStore(state => Boolean(state.authUser));
  const { data } = useQuery({
    queryKey: MY_COLLECTIONS_KEY,
    queryFn: async () => (await api.collections.listMine()).collections ?? [],
    enabled: signedIn,
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
  return signedIn ? data ?? [] : [];
};

/** The product ids one collection holds, read through its public link. Null until known. */
export const useCollectionProductIds = (slug: string | null): string[] | null => {
  const { data } = useQuery({
    queryKey: ['public-collection', slug],
    queryFn: async () => (await api.collections.getPublic(slug as string)).items.map(item => item.product_id),
    enabled: Boolean(slug),
    staleTime: 1000 * 60 * 5,
    retry: 1,
  });
  return slug ? data ?? null : null;
};
