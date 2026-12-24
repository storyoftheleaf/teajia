import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, AUTH_TOKEN_CHANGED_EVENT, getTokenClaims } from '../lib/api';
import type { SavedCollectionRow } from '../types';

export const MY_COLLECTIONS_KEY = ['my-collections'] as const;

function subscribeToSession(onChange: () => void) {
  window.addEventListener(AUTH_TOKEN_CHANGED_EVENT, onChange);
  return () => window.removeEventListener(AUTH_TOKEN_CHANGED_EVENT, onChange);
}

function getCollectionOwner() {
  return getTokenClaims()?.sub ?? null;
}

/** Who the collection shelf belongs to: the signed-in person, or null for a guest. */
export const useCollectionOwner = (): string | null =>
  React.useSyncExternalStore(subscribeToSession, getCollectionOwner, () => null);

/**
 * The one read of a person's collection shelf (made, saved and received),
 * newest first. The shop's Saved drawer and the Shared with you page both use
 * it, so they share one cache; `MY_COLLECTIONS_KEY` invalidates every owner.
 */
export const myCollectionsQuery = (owner: string | null) => ({
  queryKey: [...MY_COLLECTIONS_KEY, owner] as const,
  enabled: owner !== null,
  networkMode: 'always' as const,
  queryFn: async (): Promise<SavedCollectionRow[]> => {
    const result = await api.collections.listMine();
    if (!Array.isArray(result?.collections)) throw new Error('Invalid collections response');
    return result.collections;
  },
});

/** The signed-in person's collections. A guest has none, and nothing is asked of the server for them. */
export const useCollectionShelf = () => {
  const owner = useCollectionOwner();
  const { data, isError, isFetching, refetch } = useQuery({ ...myCollectionsQuery(owner), staleTime: 1000 * 60 * 5, retry: 1 });
  return { rows: owner ? data ?? [] : [], isError, isFetching, refetch };
};

export const useMyCollections = (): SavedCollectionRow[] => useCollectionShelf().rows;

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
