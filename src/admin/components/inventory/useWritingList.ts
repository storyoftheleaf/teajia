import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { wisdomEntryApi } from '../../../lib/wisdomEntryApi';
import { useAppStore } from '../../../lib/store';
import { useToast } from '../Toast';
import type { Product } from '../../types';

/** The teas waiting to have their About this tea written or written again, read
 *  by every place in Stock that shows it (worker/src/wisdomEntryRequests.ts). */
export function useWisdomEntryRequests(enabled = true) {
  const accountId = useAppStore(state => state.activeAccountId);
  const queryClient = useQueryClient();
  const queryKey = ['wisdom-entry-requests', accountId];
  const requests = useQuery({ queryKey, queryFn: () => wisdomEntryApi.open(), enabled, staleTime: 60_000 });
  return { requests, refresh: () => queryClient.invalidateQueries({ queryKey }) };
}

/** The writing list as Stock uses it (Adrian, 2026-12-22): Rewrite on a tea's
 *  right-click menu puts it on, and all of them are then written together. */
export function useWritingList(enabled: boolean) {
  const { showToast } = useToast();
  const { requests, refresh } = useWisdomEntryRequests(enabled);
  const rows = requests.data?.to_write;
  const ids = useMemo<ReadonlySet<string>>(() => new Set(rows?.map(row => row.product_id)), [rows]);
  const change = async (tea: Product, on: boolean) => {
    const name = tea.givenName || tea.productName;
    try {
      await (on ? wisdomEntryApi.rewrite(tea.id) : wisdomEntryApi.takeOff(tea.id));
      await refresh();
      showToast(on ? `${name} is on the writing list` : `${name} is off the writing list`, 'success',
        on ? { action: { label: 'Undo', onClick: () => { void change(tea, false); } } } : undefined);
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : 'Could not change the writing list. Try again.', 'error');
    }
  };
  return { ids, toggle: (tea: Product) => { void change(tea, !ids.has(tea.id)); } };
}
