import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Check, Pencil, Plus } from 'lucide-react';
import { BottomSheet } from '../../../components/shared/BottomSheet';
import { AnchoredMenu } from '../../../components/shared/AnchoredMenu';
import { useIsWide } from '../../../hooks/useIsWide';
import { api } from '../../../lib/api';
import { removeProductFromCollection } from '../../../lib/collectionItems';
import type { CollectionListRow } from '../../../types';

interface CollectionPillProps {
  productId: string;
}

/**
 * The Collections control on a tea (Stock rail, tea panel, Curate). A tap opens
 * every collection with a tick on the ones the tea is in: tap a row to put it
 * in or take it out, as many as you like, and the list stays open (Adrian,
 * 2026-12-19: "it's hard to remove it... hard to have it be in multiple
 * collections"). Each row renames or deletes its collection in place, and a
 * new one is made at the foot. On a desk it opens on the button; on a phone it
 * is the shared bottom sheet. The rows look like the shop's own collections
 * list (SaveCollectionPicker).
 */
export const CollectionPill: React.FC<CollectionPillProps> = ({ productId }) => {
  const [open, setOpen] = useState(false);
  const wide = useIsWide();

  const { data: inCollections } = useQuery({
    queryKey: ['product-collections', productId],
    queryFn: () => api.collections.list({ productId }),
    select: d => d.collections,
    enabled: !!productId,
  });
  const names = (inCollections ?? []).filter(c => c.status !== 'archived').map(c => c.title);
  const label = names.length === 0 ? 'Collection' : names.length === 1 ? names[0] : `In ${names.length}`;

  const button = (props: { ref?: React.Ref<HTMLButtonElement>; onClick: () => void }) => (
    <button
      ref={props.ref}
      type="button"
      onClick={props.onClick}
      aria-haspopup="menu"
      aria-expanded={open}
      title={names.length ? names.join(', ') : 'Add to a collection'}
      className={`admin-pill ${names.length ? 'admin-pill-on' : ''} tap-target`}
    >
      <BookOpen size={10} className={names.length ? 'text-tea-gold' : ''} aria-hidden="true" />
      <span className="max-w-[140px] truncate">{label}</span>
    </button>
  );

  const list = <CollectionChecklist productId={productId} close={() => setOpen(false)} />;
  if (wide) return (
    <AnchoredMenu align="right" width={340} className="max-h-[70vh] overflow-y-auto !bg-tea-elevated px-4 pb-1 pt-3" open={open} onOpenChange={setOpen}
      trigger={menu => button({ ref: menu.ref, onClick: () => setOpen(value => !value) })}>
      {() => (
        <>
          <p className="pb-2 font-display text-ui-18 text-tea-text">Collections</p>
          {list}
        </>
      )}
    </AnchoredMenu>
  );
  return (
    <>
      {button({ onClick: () => setOpen(true) })}
      <BottomSheet open={open} onOpenChange={setOpen} title="Collections" large>
        <div className="px-3 pb-2">{list}</div>
      </BottomSheet>
    </>
  );
};

const CAPS = 'text-ui-10 uppercase tracking-[0.18em]';
const LINE = 'flex min-h-12 items-center gap-2 border-t border-tea-border';

/** Every collection, ticked where the tea is in it; tap to put in or take out, rename or delete in place. */
const CollectionChecklist: React.FC<{ productId: string; close: () => void }> = ({ productId, close }) => {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [naming, setNaming] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [query, setQuery] = useState('');

  const { data: inCollections } = useQuery({
    queryKey: ['product-collections', productId],
    queryFn: () => api.collections.list({ productId }),
    select: d => d.collections,
  });
  const { data: allCollections, isLoading } = useQuery({
    queryKey: ['admin-collections'],
    queryFn: () => api.collections.list(),
    select: d => d.collections,
  });

  const inIds = new Set((inCollections ?? []).filter(c => c.status !== 'archived').map(c => c.id));
  const live = (allCollections ?? []).filter(c => c.status !== 'archived');
  const q = query.trim().toLowerCase();
  // The ones it is in come first, so taking it out is never a search away.
  const shown = (q ? live.filter(c => c.title.toLowerCase().includes(q)) : live)
    .slice().sort((a, b) => Number(inIds.has(b.id)) - Number(inIds.has(a.id)));

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['product-collections', productId] }),
      queryClient.invalidateQueries({ queryKey: ['admin-collections'] }),
    ]);
  };
  const run = async (id: string, work: () => Promise<unknown>) => {
    setBusy(id);
    setError('');
    try {
      await work();
      await refresh();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const toggle = (c: CollectionListRow) => {
    const inIt = inIds.has(c.id);
    // Show the tick change at once; the list refreshes from the server after.
    queryClient.setQueryData<{ collections: CollectionListRow[] }>(['product-collections', productId], old => ({
      collections: inIt ? (old?.collections ?? []).filter(x => x.id !== c.id) : [...(old?.collections ?? []), c],
    }));
    void run(c.id, () => (inIt ? removeProductFromCollection(c.id, productId) : api.collections.addItems(c.id, [productId])));
  };
  const startEdit = (c: CollectionListRow) => {
    setEditing(c.id);
    setDraft(c.title);
    setConfirmDelete(false);
  };
  const rename = async (event: React.FormEvent, c: CollectionListRow) => {
    event.preventDefault();
    const title = draft.trim();
    if (!title || title === c.title) { setEditing(null); return; }
    if (await run(c.id, () => api.collections.update(c.id, { title }))) setEditing(null);
  };
  const remove = async (c: CollectionListRow) => {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    if (await run(c.id, () => api.collections.update(c.id, { status: 'archived' }))) setEditing(null);
  };
  const makeNew = async (event: React.FormEvent) => {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    if (await run('new', () => api.collections.create({ title, initial_product_ids: [productId] }))) {
      setNaming(false);
      setNewTitle('');
    }
  };

  const nameClass = (on: boolean) => `min-w-0 truncate font-display text-ui-18 ${on ? 'text-tea-gold' : 'text-tea-text'}`;

  return (
    <div data-testid="collection-checklist" className="flex w-full flex-col">
      {live.length > 6 && (
        <input
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Find a collection"
          aria-label="Find a collection"
          autoComplete="off"
          className="mb-2 h-9 w-full !border-0 !border-b !border-tea-border bg-transparent text-ui-14 text-tea-text outline-none placeholder:text-tea-text-sec focus:!border-tea-gold focus:!shadow-none"
        />
      )}
      {isLoading && <p role="status" className="py-3 text-ui-13 text-tea-text-sec">Looking up collections…</p>}
      {shown.map(c => {
        const inIt = inIds.has(c.id);
        if (editing === c.id) return (
          <form key={c.id} onSubmit={event => void rename(event, c)} className={`${LINE} flex-wrap py-1`}>
            <input
              autoFocus
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Escape') setEditing(null); }}
              maxLength={120}
              aria-label="Collection name"
              className="h-9 min-w-0 flex-1 !border-0 !border-b !border-tea-border bg-transparent font-display text-ui-18 text-tea-text outline-none focus:!border-tea-gold focus:!shadow-none"
            />
            <button type="submit" disabled={busy !== null || !draft.trim()} className={`min-h-tap shrink-0 px-2 ${CAPS} text-tea-gold disabled:opacity-50`}>Save</button>
            <div className="flex w-full items-center justify-between pb-1">
              <button type="button" onClick={() => setEditing(null)} className={`min-h-tap ${CAPS} text-tea-text-sec hover:text-tea-text`}>Cancel</button>
              <button type="button" disabled={busy !== null} onClick={() => void remove(c)} className={`min-h-tap ${CAPS} ${confirmDelete ? 'text-tea-error' : 'text-tea-text-sec hover:text-tea-text'} disabled:opacity-50`}>
                {confirmDelete ? 'Delete it? Tap again' : 'Delete collection'}
              </button>
            </div>
          </form>
        );
        return (
          <div key={c.id} className={LINE}>
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={inIt}
              disabled={busy === c.id}
              onClick={() => toggle(c)}
              className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 text-left disabled:opacity-60"
            >
              <span className={nameClass(inIt)}>{c.title}</span>
              {inIt
                ? <Check className="h-4 w-4 shrink-0 text-tea-gold" aria-hidden="true" />
                : <span className="text-ui-9 uppercase leading-none tracking-[0.14em] text-tea-text-sec">Add</span>}
            </button>
            <button
              type="button"
              onClick={() => startEdit(c)}
              aria-label={`Rename or delete ${c.title}`}
              className="tap-target flex shrink-0 items-center justify-center border-l border-tea-border pl-3 text-tea-text-sec transition-colors hover:text-tea-gold"
            >
              <Pencil size={13} aria-hidden="true" />
            </button>
          </div>
        );
      })}
      {!isLoading && q && shown.length === 0 && <p className="py-3 text-ui-13 text-tea-text-sec">No collection matches that.</p>}
      {naming ? (
        <form onSubmit={event => void makeNew(event)} className={`${LINE} py-1`}>
          <input
            autoFocus
            value={newTitle}
            onChange={e => setNewTitle(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') { setNaming(false); setNewTitle(''); } }}
            maxLength={120}
            placeholder="Name the collection"
            aria-label="New collection name"
            className="h-9 min-w-0 flex-1 !border-0 !border-b !border-tea-border bg-transparent font-display text-ui-18 text-tea-text outline-none placeholder:text-tea-text-sec focus:!border-tea-gold focus:!shadow-none"
          />
          <button type="submit" disabled={busy !== null || !newTitle.trim()} className={`min-h-tap shrink-0 px-2 ${CAPS} text-tea-gold disabled:opacity-50`}>Make</button>
        </form>
      ) : (
        <button type="button" onClick={() => setNaming(true)} className={`${LINE} justify-between text-tea-text-sec transition-colors hover:text-tea-gold`}>
          <span className={CAPS}>New collection</span>
          <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </button>
      )}
      {error && <p role="alert" className="py-2 text-ui-12 text-tea-error">{error}</p>}
      <Link to="/admin/collections" onClick={close} className={`${LINE} justify-between ${CAPS} text-tea-text-sec transition-colors hover:text-tea-text`}>
        All collections
        <span aria-hidden="true">›</span>
      </Link>
    </div>
  );
};
