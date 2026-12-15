import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, ChevronDown, Plus, Loader2, Check } from 'lucide-react';
import { BottomSheet, SheetOption } from '../../../components/shared/BottomSheet';
import { Button } from '../../../components/shared/Button';
import { api } from '../../../lib/api';

const LAST_ID_KEY = 'teajia_last_collection_id';
const LAST_TITLE_KEY = 'teajia_last_collection_title';

interface CollectionPillProps {
  productId: string;
}

/**
 * Compact "Add to collection" control for the always-visible toggle row in
 * ProductEditPanel. Two gestures in one pill:
 *   • Tap the body → file this product into the LAST collection used (global,
 *     remembered in localStorage). No second click. Flashes a check.
 *   • Tap the caret → a sheet of every collection, searchable, with New
 *     collection on top; choosing one adds it and closes.
 * First-ever use (no last collection): the body opens the picker too.
 *
 * Reuses the same React Query keys as ProductCollectionsSection so membership
 * stays consistent if both are mounted.
 */
export const CollectionPill: React.FC<CollectionPillProps> = ({ productId }) => {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [query, setQuery] = useState('');

  const lastId = typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_ID_KEY) : null;
  const lastTitle = typeof localStorage !== 'undefined' ? localStorage.getItem(LAST_TITLE_KEY) : null;

  const { data: inCollections } = useQuery({
    queryKey: ['product-collections', productId],
    queryFn: () => api.collections.list({ productId }),
    select: d => d.collections,
    enabled: !!productId,
  });

  const { data: allCollections, isLoading: loadingAll } = useQuery({
    queryKey: ['admin-collections'],
    queryFn: () => api.collections.list(),
    select: d => d.collections,
    enabled: open,
  });

  const membershipIds = new Set((inCollections ?? []).map(c => c.id));
  const available = (allCollections ?? []).filter(c => c.status !== 'archived' && !membershipIds.has(c.id));
  const memberCount = (inCollections ?? []).length;
  const q = query.trim().toLowerCase();
  const shown = q ? available.filter(c => c.title.toLowerCase().includes(q)) : available;

  // Last collection is only a valid one-tap target if the product isn't already in it.
  const lastUsable = !!lastId && !membershipIds.has(lastId);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['product-collections', productId] });
    queryClient.invalidateQueries({ queryKey: ['admin-collections'] });
  };

  const remember = (id: string, title: string) => {
    try {
      localStorage.setItem(LAST_ID_KEY, id);
      localStorage.setItem(LAST_TITLE_KEY, title);
    } catch { /* storage disabled, degrade to no last-used */ }
  };

  const flashOk = () => {
    setFlash(true);
    setTimeout(() => setFlash(false), 1100);
  };

  const addTo = async (id: string, title: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await api.collections.addItems(id, [productId]);
      remember(id, title);
      invalidate();
      setOpen(false);
      flashOk();
    } finally { setBusy(false); }
  };

  const createAndAdd = async () => {
    const title = newTitle.trim();
    if (!title || busy) return;
    setBusy(true);
    try {
      const res = await api.collections.create({ title, initial_product_ids: [productId] });
      remember(res.id, title);
      invalidate();
      setCreating(false);
      setNewTitle('');
      setOpen(false);
      flashOk();
    } finally { setBusy(false); }
  };

  // Body tap: file into last collection if usable, else open the picker.
  const onBodyClick = () => {
    if (busy) return;
    if (lastUsable && lastId && lastTitle) {
      addTo(lastId, lastTitle);
    } else {
      setOpen(v => !v);
    }
  };

  const bodyLabel = flash
    ? 'Added'
    : lastUsable && lastTitle
      ? lastTitle
      : memberCount > 0
        ? `In ${memberCount}`
        : 'Collection';

  return (
    <div className="relative inline-flex">
      {/* The pill: body (tap = file into last / open) + caret (tap = open picker). */}
      <div className={`admin-pill ${memberCount > 0 ? 'admin-pill-on' : ''} !pr-1.5 !gap-0`}>
        <button
          type="button"
          onClick={onBodyClick}
          disabled={busy}
          title={lastUsable && lastTitle ? `Add to ${lastTitle}` : 'Add to a collection'}
          className="inline-flex items-center gap-1 pr-1.5 disabled:opacity-50"
        >
          {busy ? (
            <Loader2 size={10} className="animate-spin" />
          ) : flash ? (
            <Check size={10} className="text-tea-gold" />
          ) : (
            <BookOpen size={10} className={memberCount > 0 ? 'text-tea-gold' : ''} />
          )}
          <span className="max-w-[120px] truncate">{bodyLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => setOpen(true)}
          disabled={busy}
          aria-label="Choose a collection"
          aria-haspopup="dialog"
          className="inline-flex items-center pl-1 border-l border-admin-border/60 disabled:opacity-50 tap-target"
        >
          <ChevronDown size={11} />
        </button>
      </div>
      {/* A sheet, not a dropdown: it scrolls and searches however many collections there are (Adrian, 2026-12-15). */}
      <BottomSheet open={open} onOpenChange={o => { setOpen(o); if (!o) { setCreating(false); setQuery(''); } }} title="Add to a collection" large>
        <div className="space-y-2 px-2 pb-2">
          {creating ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') void createAndAdd();
                  if (e.key === 'Escape') { setCreating(false); setNewTitle(''); }
                }}
                placeholder="Name the new collection"
                aria-label="New collection name"
                autoFocus
                className="input-field min-h-tap min-w-0 flex-1 px-3 py-2 text-ui-16"
              />
              <Button type="button" variant="primary" onClick={() => void createAndAdd()} disabled={!newTitle.trim() || busy}>Add</Button>
            </div>
          ) : (
            <SheetOption label="New collection" leading={<Plus size={16} className="text-tea-gold" />} onSelect={() => setCreating(true)} />
          )}
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Find a collection"
            aria-label="Find a collection"
            autoComplete="off"
            className="input-field min-h-tap w-full px-3 py-2 text-ui-16"
          />
          {loadingAll ? (
            <p role="status" className="px-3 text-ui-13 text-tea-text-sec">Looking up collections…</p>
          ) : shown.length === 0 ? (
            <p className="px-3 text-ui-13 text-tea-text-sec">
              {query.trim() ? 'No collection matches that.' : memberCount > 0 ? 'In all your collections.' : 'No collections yet.'}
            </p>
          ) : (
            <div role="list">
              {shown.map(c => (
                <div role="listitem" key={c.id}>
                  <SheetOption label={c.title} hint={c.id === lastId ? 'Last used' : undefined} onSelect={() => void addTo(c.id, c.title)} />
                </div>
              ))}
            </div>
          )}
        </div>
      </BottomSheet>
    </div>
  );
};
