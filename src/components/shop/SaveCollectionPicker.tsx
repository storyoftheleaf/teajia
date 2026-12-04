import React, { useEffect, useId, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Icons } from '../Icons';
import { AnchoredMenu } from '../shared/AnchoredMenu';
import { Button } from '../shared/Button';
import { useAppStore } from '../../lib/store';
import { addToMadeCollection, makeCollection, removeFromMadeCollection } from '../../lib/madeCollectionsApi';
import { MY_COLLECTIONS_KEY, useCollectionOwner, useMyCollections } from '../../hooks/useMyCollections';
import type { SavedCollectionRow } from '../../types';
import { createHold } from './holdPress';
import { afterSaveTap, clearSaveNote, SAVE_NOTE_VARIANT, useSaveNote } from './saveNote';
import { SaveMomentPreview } from './SaveMomentPreview';
import { ToastContainer } from '../shared/Toast';

/**
 * Save and collections in one place (Adrian, 2026-12-04: "when you hit save,
 * it should save. But you should also be able to put them in the collection").
 * A tap on the button still saves at once. Holding it (or a right-click, or
 * Shift+Enter) opens this picker: the collections the person made, ticked
 * where the tea is already in, and a way to start a new one with this tea.
 * Choosing a collection saves the tea too. After a tap that saves, a short
 * note says "Saved" and offers the same picker (saveNote.ts). A guest gets no
 * picker and no note: holding does what a tap does.
 */
export interface HoldTrigger {
  /** Spread onto the button. Empty when there is no picker (a guest, or nothing to collect). */
  props: React.ComponentPropsWithRef<'button'>;
  /** Call first in the button's onClick: true means this click ended a hold, so do nothing. */
  swallowClick: () => boolean;
  /** Call after a tap on the button toggled Save, with whether the tea was saved before it. */
  afterTap: (wasSaved: boolean) => void;
}

const NO_HOLD: HoldTrigger = { props: {}, swallowClick: () => false, afterTap: () => {} };
const ROW = 'flex min-h-tap w-full shrink-0 items-center justify-between gap-3 px-3 text-left text-ui-13 text-tea-text transition-colors hover:bg-tea-accent-sub disabled:opacity-60';

export const SaveCollectionPicker: React.FC<{ productId?: string; name?: string; children: (hold: HoldTrigger) => React.ReactNode }> = ({ productId, name = '', children }) => {
  const owner = useCollectionOwner();
  if (!productId || !owner) return <>{children(NO_HOLD)}</>;
  return <Picker productId={productId} name={name}>{children}</Picker>;
};

const Picker: React.FC<{ productId: string; name: string; children: (hold: HoldTrigger) => React.ReactNode }> = ({ productId, name, children }) => {
  const [open, setOpen] = useState(false);
  const hold = useMemo(() => createHold(() => {
    if ('vibrate' in navigator) navigator.vibrate?.(10);
    setOpen(true);
  }), []);
  useEffect(() => hold.cancel, [hold]);
  // The note after a tap on Save belongs to this button while its key is the one showing.
  const noteKey = useId();
  const noted = useSaveNote() === noteKey;
  useEffect(() => { if (open) clearSaveNote(); }, [open]);

  const trigger = (ref: React.Ref<HTMLButtonElement>) => children({
        swallowClick: hold.swallowClick,
        afterTap: wasSaved => afterSaveTap(noteKey, wasSaved),
        props: {
          ref,
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'aria-keyshortcuts': 'Shift+Enter',
          onPointerDown: event => {
            if (event.button !== 0) return;
            // Keep the press on the button, so lifting over the open picker still ends here.
            try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not every browser lets a button hold a pointer */ }
            hold.down(event.clientX, event.clientY);
          },
          onPointerMove: event => hold.move(event.clientX, event.clientY),
          onPointerUp: hold.up,
          onPointerCancel: hold.cancel,
          onContextMenu: event => {
            event.preventDefault();
            event.stopPropagation();
            hold.cancel();
            setOpen(true);
          },
          onKeyDown: event => {
            if (event.key !== 'Enter' || !event.shiftKey) return;
            event.preventDefault();
            event.stopPropagation();
            setOpen(true);
          },
        },
      });

  if (SAVE_NOTE_VARIANT !== 0) {
    return <SaveMomentPreview variant={SAVE_NOTE_VARIANT} noteKey={noteKey} productId={productId} name={name} noted={noted} open={open} setOpen={setOpen} trigger={trigger} />;
  }

  return (
    <>
    {noted && !open && (
      <ToastContainer
        toasts={[{ id: noteKey, message: 'Saved', type: 'note', action: { label: 'Add to a collection', onClick: () => setOpen(true) } }]}
        onDismiss={clearSaveNote}
      />
    )}
    <AnchoredMenu
      align="left"
      width={232}
      className="max-h-[60vh] overflow-y-auto !bg-tea-elevated"
      open={open}
      onOpenChange={setOpen}
      trigger={menu => trigger(menu.ref)}
    >
      {close => <PickerRows productId={productId} close={close} />}
    </AnchoredMenu>
    </>
  );
};

/** How the list is dressed: today's menu, or one of the preview's looks. */
export type PickerLook = 'menu' | 'ledger' | 'cells';

export const PickerRows: React.FC<{ productId: string; close: () => void; look?: PickerLook }> = ({ productId, close, look = 'menu' }) => {
  const queryClient = useQueryClient();
  const made = useMyCollections().filter(row => row.source === 'made');
  const [busy, setBusy] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');

  const keep = () => {
    const state = useAppStore.getState();
    if (!state.favoriteTeas.includes(productId)) state.toggleFavoriteTea(productId);
  };
  const run = async (id: string, work: () => Promise<unknown>, slug?: string | null) => {
    setBusy(id);
    setError('');
    try {
      await work();
      await queryClient.invalidateQueries({ queryKey: MY_COLLECTIONS_KEY });
      if (slug) void queryClient.invalidateQueries({ queryKey: ['public-collection', slug] });
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not work. Try again.');
      return false;
    } finally {
      setBusy(null);
    }
  };
  const toggle = (row: SavedCollectionRow) => {
    const inIt = row.product_ids?.includes(productId) ?? false;
    if (!inIt) keep();
    void run(row.id, () => (inIt ? removeFromMadeCollection(row.id, productId) : addToMadeCollection(row.id, productId)), row.slug);
  };
  const makeNew = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = title.trim();
    if (!name) return;
    keep();
    if (await run('new', () => makeCollection({ title: name, product_ids: [productId] }))) close();
  };

  if (look !== 'menu') {
    const cells = look === 'cells';
    const row = cells
      ? 'flex h-11 max-w-full flex-[1_0_auto] flex-col items-center justify-center gap-1 bg-tea-bg px-3 disabled:opacity-60 lg:flex-none lg:px-6'
      : 'flex min-h-12 w-full items-center justify-between gap-3 border-t border-tea-border text-left disabled:opacity-60';
    const caps = 'text-ui-9 uppercase leading-none tracking-[0.14em]';
    return (
      <div className={cells ? 'flex w-full flex-wrap gap-px bg-tea-border lg:w-auto' : 'flex w-full flex-col'}>
        {made.map(item => {
          const inIt = item.product_ids?.includes(productId) ?? false;
          return (
            <button key={item.id} type="button" role="menuitemcheckbox" aria-checked={inIt} disabled={busy !== null} onClick={() => toggle(item)} className={row}>
              {cells ? (
                <>
                  <span className={`${caps} ${inIt ? 'text-tea-gold' : 'text-tea-text-sec'}`}>{inIt ? 'In' : 'Add to'}</span>
                  <span className={`max-w-full truncate whitespace-nowrap font-display text-ui-15 leading-none ${inIt ? 'text-tea-gold' : 'text-tea-text'}`}>{item.title}</span>
                </>
              ) : (
                <>
                  <span className={`min-w-0 truncate font-display text-ui-18 ${inIt ? 'text-tea-gold' : 'text-tea-text'}`}>{item.title}</span>
                  {inIt
                    ? <Icons.Check className="h-4 w-4 shrink-0 text-tea-gold" aria-hidden="true" />
                    : <span className={`${caps} shrink-0 text-tea-text-sec`}>Add</span>}
                </>
              )}
            </button>
          );
        })}
        {naming ? (
          <form onSubmit={makeNew} className={cells ? 'flex h-11 flex-[1_0_100%] items-center gap-2 bg-tea-bg px-2' : 'flex min-h-12 items-center gap-2 border-t border-tea-border py-1'}>
            <input autoFocus value={title} onChange={event => setTitle(event.target.value)} maxLength={120} placeholder="Name the collection" aria-label="Collection name"
              className="h-9 min-w-0 flex-1 border-0 border-b border-tea-border bg-transparent font-display text-ui-18 text-tea-text outline-none placeholder:text-tea-text-sec focus:border-tea-gold" />
            <button type="submit" disabled={busy !== null || !title.trim()} className="min-h-tap shrink-0 px-2 text-ui-10 uppercase tracking-[0.15em] text-tea-gold disabled:opacity-50">Make</button>
          </form>
        ) : (
          <button type="button" role="menuitem" onClick={() => setNaming(true)} className={cells ? `${row} !flex-row !gap-1.5 text-tea-text-sec hover:text-tea-gold` : `${row} text-tea-text-sec hover:text-tea-gold`}>
            <span className="text-ui-10 uppercase tracking-[0.15em]">New collection</span>
            <Icons.Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}
        {error && <p role="alert" className="w-full bg-tea-bg py-2 text-ui-12 text-tea-error">{error}</p>}
      </div>
    );
  }

  return (
    <>
      {made.map(row => {
        const inIt = row.product_ids?.includes(productId) ?? false;
        return (
          <button key={row.id} type="button" role="menuitemcheckbox" aria-checked={inIt} disabled={busy !== null} onClick={() => toggle(row)} className={ROW}>
            <span className="min-w-0 truncate">{row.title}</span>
            {inIt && <Icons.Check className="h-3.5 w-3.5 shrink-0 text-tea-gold" aria-hidden="true" />}
          </button>
        );
      })}
      {naming ? (
        <form onSubmit={makeNew} className={`flex items-center gap-2 px-3 py-2 ${made.length ? 'border-t border-tea-border' : ''}`}>
          <input
            autoFocus
            value={title}
            onChange={event => setTitle(event.target.value)}
            maxLength={120}
            placeholder="Name"
            aria-label="Collection name"
            className="input-field min-h-tap min-w-0 flex-1 px-3 py-2 text-ui-16"
          />
          <Button type="submit" variant="primary" size="sm" disabled={busy !== null || !title.trim()}>Make</Button>
        </form>
      ) : (
        <button type="button" role="menuitem" onClick={() => setNaming(true)} className={`${ROW} ${made.length ? 'border-t border-tea-border' : ''}`}>
          <span>New collection</span>
          <Icons.Plus className="h-3.5 w-3.5 shrink-0 text-tea-text-sec" aria-hidden="true" />
        </button>
      )}
      {error && <p role="alert" className="px-3 py-2 text-ui-12 text-tea-error">{error}</p>}
    </>
  );
};
