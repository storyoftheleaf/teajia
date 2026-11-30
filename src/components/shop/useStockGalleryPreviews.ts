import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { usePrivateQueryScope } from '../../admin/hooks/usePrivateQueryScope';
import { API_URL, authedBlobFetch, authedFetch } from '../../lib/api';

type PreviewGalleries = Record<string, { proposalId: string; photoCount: number }>;

const galleryEndpoint = API_URL + '/api/admin/stock-gallery/';
const noCovers: Record<string, string> = {};
const noPhotos: string[] = [];

function usePreviewGalleries(enabled: boolean) {
  const scope = usePrivateQueryScope();
  const [accountId, userId] = scope.key;
  const ready = enabled && scope.ready;
  const { data } = useQuery({
    queryKey: ['private-shop-gallery-previews', ...scope.key],
    enabled: ready,
    retry: false,
    staleTime: 30_000,
    gcTime: 30_000,
    queryFn: async ({ signal }): Promise<PreviewGalleries> => authedFetch(galleryEndpoint + 'previews', {
      signal, cache: 'no-store', expectedAuth: { accountId, userId }, reportIncident: false,
    }),
  });
  return { scope, ready, galleries: ready ? data : undefined };
}

function usePhotoUrls(keys: Record<string, string>, scope: ReturnType<typeof usePrivateQueryScope>, enabled: boolean) {
  const key = JSON.stringify([scope.key, keys]);
  const [accountId, userId] = scope.key;
  const { data } = useQuery({
    queryKey: ['private-shop-gallery-images', key],
    enabled: enabled && scope.ready && Object.keys(keys).length > 0,
    retry: false,
    staleTime: 30_000,
    gcTime: 30_000,
    queryFn: async ({ signal }) => {
      const entries = Object.entries(keys);
      const images: Record<string, Blob> = {};
      for (let start = 0; start < entries.length && !signal.aborted; start += 4) {
        await Promise.all(entries.slice(start, start + 4).map(async ([imageKey, path]) => {
          try {
            images[imageKey] = await authedBlobFetch(galleryEndpoint + path, {
              signal, cache: 'no-store', expectedAuth: { accountId, userId }, reportIncident: false,
            });
          } catch {
            // The saved Stock photo remains the fallback for an unavailable proposal photo.
          }
        }));
      }
      return images;
    },
  });
  const [loaded, setLoaded] = useState<{ key: string; urls: Record<string, string> }>();
  useEffect(() => {
    if (!(enabled && scope.ready && data)) return;
    const urls = Object.fromEntries(Object.entries(data).map(([id, blob]) => [id, URL.createObjectURL(blob)]));
    setLoaded({ key, urls });
    return () => Object.values(urls).forEach(url => URL.revokeObjectURL(url));
  }, [data, enabled, key, scope.ready]);
  return enabled && scope.ready && loaded?.key === key ? loaded.urls : noCovers;
}

export function useStockGalleryCovers(enabled: boolean, productIds: readonly string[]): Record<string, string> {
  const { scope, ready, galleries } = usePreviewGalleries(enabled);
  const keys = Object.fromEntries([...new Set(productIds)].sort().flatMap(id => {
    const proposal = galleries?.[id];
    return proposal ? [[id, id + '/' + proposal.proposalId + '/1']] : [];
  }));
  return usePhotoUrls(keys, scope, ready);
}

export function useStockGalleryPhotos(stockId: string | null): string[] {
  const { scope, ready, galleries } = usePreviewGalleries(Boolean(stockId));
  const proposal = stockId ? galleries?.[stockId] : undefined;
  const keys = useMemo(() => proposal && stockId ? Object.fromEntries(
    Array.from({ length: proposal.photoCount }, (_, index) =>
      [String(index + 1), stockId + '/' + proposal.proposalId + '/' + (index + 1)]),
  ) : {}, [proposal, stockId]);
  const urls = usePhotoUrls(keys, scope, ready);
  return useMemo(() => {
    const photos = Object.values(urls);
    return photos.length > 0 && photos.length === Object.keys(keys).length ? photos : noPhotos;
  }, [keys, urls]);
}
