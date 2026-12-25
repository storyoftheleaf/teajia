import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, hasToken } from '../../lib/api';
import { hydrateCompassEntries } from '../../lib/teaCompassSync';
import type { WaitingShare } from './WaitingFromOthers';

interface IncomingShare { id: string; tea_key: string; shared_metadata: any; source_user_name?: string; source_account_name?: string }

/** Teas another shop shared, not yet taken or turned down, with Take it and Not
 *  now. Curate's Waiting and Stock's Needs you both read it. */
export function useIncomingShares(on = true) {
  const queryClient = useQueryClient();
  // Answered ones leave the list at once, before the next read.
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const [acting, setActing] = useState<string | null>(null);
  const { data: incoming } = useQuery({
    queryKey: ['compass-incoming'],
    queryFn: () => api.compass.getIncoming(),
    enabled: on && hasToken(),
    refetchInterval: 60_000,
    select: (data: any) => (data?.shares || []) as IncomingShare[],
  });
  const dismiss = (id: string) => { setActing(id); setDismissed(now => new Set([...now, id])); };
  const restore = (id: string) => setDismissed(now => { const next = new Set(now); next.delete(id); return next; });
  const accept = useMutation({
    mutationFn: (id: string) => api.compass.acceptShare(id),
    onMutate: dismiss,
    onSuccess: async () => {
      await hydrateCompassEntries();
      queryClient.invalidateQueries({ queryKey: ['compass-incoming'] });
    },
    onError: (_, id) => restore(id),
    onSettled: () => setActing(null),
  });
  const decline = useMutation({
    mutationFn: (id: string) => api.compass.declineShare(id),
    onMutate: dismiss,
    onError: (_, id) => restore(id),
    onSettled: () => {
      setActing(null);
      queryClient.invalidateQueries({ queryKey: ['compass-incoming'] });
    },
  });
  const shares = useMemo((): WaitingShare[] => (incoming ?? []).filter(share => !dismissed.has(share.id)).map(share => {
    const meta = share.shared_metadata || {};
    return { id: share.id, from: share.source_user_name || share.source_account_name || 'A taster', name: meta.name || meta.teaName || share.tea_key || 'Unnamed card',
      detail: [meta.type, meta.year].filter(Boolean).join(' · '), type: meta.type ?? null, photo: (Array.isArray(meta.photos) ? meta.photos.find(Boolean) : undefined) || undefined };
  }), [incoming, dismissed]);
  return { shares, acting, take: accept.mutate, decline: decline.mutate, error: accept.error ?? decline.error };
}
