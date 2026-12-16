import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../../lib/api';
import { useWisdomEntryIds } from '../../../components/curate/useWisdomEntryIds';
import { useAppStore } from '../../../lib/store';

// A tea goes on the shop once its About this tea (its Tea Wisdom entry) is
// written, and starting that writing is one tap (Adrian, 2026-12-16: "easy to
// activate and write it out rather than waiting forever"). The server keeps the
// same rule (worker/src/wisdomEntryRequests.ts); this says what the Stock
// page's listing part shows: written, missing, or being written.

export type ListingEntry = { state: 'written' | 'missing' | 'requested'; request: () => Promise<void> };

export function useListingEntry(productId: string | undefined, type: string | null | undefined, enabled = true): ListingEntry | null {
  const accountId = useAppStore(state => state.activeAccountId);
  const queryClient = useQueryClient();
  const teaware = /teaware/i.test(type ?? '');
  const ids = useWisdomEntryIds(enabled && !!productId && !teaware);
  const written = !!productId && !!ids?.has(productId);
  const requests = useQuery({
    queryKey: ['wisdom-entry-requests', accountId],
    queryFn: () => api.products.wisdomEntryRequests(),
    enabled: enabled && !!productId && !teaware && !!ids && !written,
    staleTime: 60_000,
  });
  if (!enabled || !productId || teaware || !ids) return null;
  const request = async () => {
    await api.products.requestWisdomEntry(productId);
    await queryClient.invalidateQueries({ queryKey: ['wisdom-entry-requests', accountId] });
  };
  if (written) return { state: 'written', request };
  const asked = requests.data?.to_write.some(row => row.product_id === productId) ?? false;
  return { state: asked ? 'requested' : 'missing', request };
}
