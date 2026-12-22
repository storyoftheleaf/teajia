import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { wisdomEntryApi } from '../../../lib/wisdomEntryApi';
import { useAppStore } from '../../../lib/store';
import { useToast } from '../Toast';
import { inStockPlace, type StockPlaceFilter } from './stock/StockRowEditing';
import { notesKeyOfRow } from './sampleRows';
import { useWaitingNotes } from '../../../lib/teaNotes';
import { useTeaCompassStore } from '../../../lib/teaCompassStore';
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
function useWritingList(enabled: boolean) {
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

/** The teas Stock lists: one place's (Private, Shop, Published; samples keep their
 *  own room), the whole writing list while its To write chip is on (?view=write),
 *  or every tea and sample with a note not used yet (?view=notes). */
export function useStockShown(table: Product[], all: Product[], place: StockPlaceFilter | null, view: 'write' | 'notes' | null, enabled: boolean, wares: boolean) {
  const writing = useWritingList(enabled);
  const waiting = useWaitingNotes();
  const entries = useTeaCompassStore(state => state.entries);
  const toWrite = useMemo(() => all.filter(product => product.type !== 'Teaware' && writing.ids.has(product.id)), [all, writing.ids]);
  const writeMode = view === 'write' && toWrite.length > 0;
  const notesMode = view === 'notes';
  const withNotes = useMemo(() => {
    const onShelf = all.filter(product => (product.type === 'Teaware') === wares && waiting.has(product.id));
    if (notesMode) return { teas: table.filter(product => waiting.has(notesKeyOfRow(product.id))), count: 0 };
    // Samples join the list only while it is open, so they are counted from their notes.
    const shelfIds = new Set(all.map(product => product.id));
    const samples = entries.filter(entry => waiting.has(entry.id) && (entry.category === 'teaware') === wares && !(entry.draftProductId && shelfIds.has(entry.draftProductId)));
    return { teas: onShelf, count: onShelf.length + samples.length };
  }, [all, table, entries, waiting, notesMode, wares]);
  const placeProducts = useMemo(() => writeMode ? toWrite : notesMode ? withNotes.teas : place ? table.filter(product => inStockPlace(product, place)) : table, [writeMode, notesMode, withNotes, toWrite, table, place]);
  return { placeProducts, writing, toWrite, writeMode, notesMode, notesCount: notesMode ? withNotes.teas.length : withNotes.count };
}
