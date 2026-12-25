import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LedgerTransaction } from '../../lib/ledgerStore';

/**
 * Tags to print: the teas Adrian has picked for the next sheet, with how many
 * of each, per shop. Added from a tea's panel or from an order's "Print tea
 * tags"; printed over Stock or Curate (`?tags=1`, `TagListDoor`).
 *
 * Kept on this device for now. Adrian picks on the phone and prints from the
 * computer, so the list should follow the account (a small server table, see
 * docs/agents/TEA-SYSTEM-MAP.md); moving it loses nothing that matters.
 */
export interface TagListRow { id: string; count: number }

interface TagListState {
  lists: Record<string, TagListRow[]>;
  add: (account: string, ids: readonly string[]) => void;
  step: (account: string, id: string, by: number) => void;
  clear: (account: string) => void;
}

export const TAG_COUNT_MAX = 99;

/** Adding a tea already on the list raises its count; minus at one takes it off. */
export function stepTagList(rows: readonly TagListRow[], id: string, by: number): TagListRow[] {
  const at = rows.findIndex(row => row.id === id);
  if (at < 0) return by > 0 ? [...rows, { id, count: Math.min(TAG_COUNT_MAX, by) }] : [...rows];
  const count = Math.min(TAG_COUNT_MAX, rows[at].count + by);
  return count < 1 ? rows.filter(row => row.id !== id) : rows.map(row => row.id === id ? { ...row, count } : row);
}

export const useTeaTagList = create<TagListState>()(persist(set => ({
  lists: {},
  add: (account, ids) => set(state => ({
    lists: { ...state.lists, [account]: ids.reduce((rows, id) => stepTagList(rows, id, 1), state.lists[account] ?? []) },
  })),
  step: (account, id, by) => set(state => ({ lists: { ...state.lists, [account]: stepTagList(state.lists[account] ?? [], id, by) } })),
  clear: account => set(state => ({ lists: { ...state.lists, [account]: [] } })),
}), { name: 'teajia-tea-tags' }));

/** The Curate teas on an order, each once (a tea on two lines gets one tag). */
export function orderTagIds(transaction: Pick<LedgerTransaction, 'items'>): string[] {
  return [...new Set(transaction.items.flatMap(item => item.compassEntryId ? [item.compassEntryId] : []))];
}

/** Where the list opens for someone in neither room. */
export const TAG_LIST_HREF = '/admin/compass?tab=library&tags=1';
