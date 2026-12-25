import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Share } from 'lucide-react';
import { Icons } from '../Icons';
import { authPagePath } from '../../lib/authNavigation';
import { AnchoredMenu } from '../shared/AnchoredMenu';
import { useAppStore } from '../../lib/store';
import { addToMadeCollection, makeCollection, removeFromMadeCollection } from '../../lib/madeCollectionsApi';
import { MY_COLLECTIONS_KEY, useCollectionOwner, useCollectionShelf } from '../../hooks/useMyCollections';
import type { SavedCollectionRow } from '../../types';
import { createHold } from './holdPress';
import { afterSaveTap, clearSaveNote, useSaveNote } from './saveNote';
import { BottomSheet } from '../shared/BottomSheet';
import { useIsWide } from '../../hooks/useIsWide';
import { ShareCollectionButton } from './ShareCollection';
import { ToastContainer } from '../shared/Toast';
import { Button } from '../shared/Button';

/**
 * Save and collections in one place (Adrian, 2026-12-04: "when you hit save,
 * it should save. But you should also be able to put them in the collection").
 *
 * A tap on the button still saves at once. For a signed-in person a line then
 * opens in the tea's own row for four seconds: "Saved", and "Add to a
 * collection". That line, holding the button, a right-click or Shift+Enter
 * all open the same list, titled with the tea: Likes first (where every save
 * goes), then the collections the person made, each with a tick and a quiet
 * Share, then "New collection" and the way to their collections. On a phone
 * it is the shared bottom sheet, with the tea brought into view above it; on
 * a desk it is a panel on the button. A guest gets none of it: holding does
 * what a tap does.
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
const CAPS = 'text-ui-10 uppercase tracking-[0.18em]';

export const SaveCollectionPicker: React.FC<{ productId?: string; name?: string; children: (hold: HoldTrigger) => React.ReactNode }> = ({ productId, name = '', children }) => {
  const owner = useCollectionOwner();
  if (!productId || !owner) return <>{children(NO_HOLD)}</>;
  return <Picker key={JSON.stringify([owner, productId])} productId={productId} name={name}>{children}</Picker>;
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

  const button = useRef<HTMLButtonElement | null>(null);
  const wide = useIsWide();
  const row = () => button.current?.closest('[data-tea-ledger-row], [data-save-card]') ?? null;
  // The "Saved" line opens inside the tea's own row; a Save button outside a row gets the short message instead.
  const [slot, setSlot] = useState<Element | null>(null);
  useLayoutEffect(() => { setSlot(noted ? row()?.querySelector('[data-save-slot]') ?? null : null); }, [noted]);
  // On a phone the collections rise as a sheet: bring the tea up into the space above it first, so it stays in view.
  useLayoutEffect(() => {
    if (!open || wide || row()?.hasAttribute('data-save-card')) return;
    const top = row()?.getBoundingClientRect().top;
    if (top !== undefined && top > window.innerHeight * 0.25) window.scrollBy({ top: top - 72 });
  }, [open, wide]);
  const close = () => setOpen(false);

  const trigger = (menuRef: React.Ref<HTMLButtonElement>) => children({
        swallowClick: hold.swallowClick,
        afterTap: wasSaved => afterSaveTap(noteKey, wasSaved),
        props: {
          // One element, two holders: the desk panel anchors to it, and the row's slot is found from it.
          ref: element => {
            button.current = element;
            if (menuRef && typeof menuRef === 'object') (menuRef as React.MutableRefObject<HTMLButtonElement | null>).current = element;
          },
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


  const list = <PickerRows productId={productId} close={close} />;
  return (
    <>
      {noted && !open && (slot ? createPortal(
        <div
          role="status"
          className="flex flex-wrap animate-[fadeIn_0.2s_ease-out] cursor-default items-center justify-between gap-x-2 border-t border-tea-border motion-reduce:animate-none sm:justify-start sm:gap-x-4"
          onClick={event => event.stopPropagation()}
        >
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap py-1 font-sans text-ui-13 text-tea-text-sec">
            <Icons.Check className="h-4 w-4 text-tea-gold" aria-hidden="true" />
            Kept for you
          </span>
          <Button type="button" variant="quiet" className="underline decoration-tea-gold underline-offset-4" onClick={() => setOpen(true)}>
            Add to a collection
          </Button>
        </div>,
        slot,
      ) : (
        <ToastContainer
          toasts={[{ id: noteKey, message: 'Kept for you', type: 'note', action: { label: 'Add to a collection', onClick: () => setOpen(true) } }]}
          onDismiss={clearSaveNote}
        />
      ))}
      <AnchoredMenu align="left" width={320} className="max-h-[70vh] overflow-y-auto !bg-tea-elevated px-4 pb-1 pt-3" open={wide && open} onOpenChange={setOpen} trigger={menu => trigger(menu.ref)}>
        {() => (
          <>
            <p className="shrink-0 truncate pb-2 font-display text-ui-18 text-tea-text">{name}</p>
            {list}
          </>
        )}
      </AnchoredMenu>
      <BottomSheet quiet abovePanel open={!wide && open} onOpenChange={setOpen} title={name || 'Collections'} className="save-sheet !bg-tea-bg">
        <div className="px-3" onClick={event => event.stopPropagation()}>{list}</div>
      </BottomSheet>
    </>
  );
};

/**
 * One button for every way of keeping a tea (Adrian, 2026-12-17: "a button to
 * collect... add to a collection, save it to your own or share it with another
 * all from that one button"). A tap opens the list at once: Kept, the person's
 * own collections and a new one, then sharing the tea. A guest gets Kept and
 * sharing. On a phone it is the shared bottom sheet; on a desk a panel.
 */
export const CollectButton: React.FC<{ productId: string; name: string; kept: boolean; onShare: () => void; shareCopied: boolean; className: string; children: React.ReactNode }> = ({ productId, name, kept, onShare, shareCopied, className, children }) => {
  const [open, setOpen] = useState(false);
  const wide = useIsWide();
  const owner = useCollectionOwner();
  const signedIn = owner !== null;
  // Drawn once first asked for: nothing of the list is on the page (or in a server render) before.
  const [asked, setAsked] = useState(false);
  const list = <PickerRows key={JSON.stringify([owner, productId])} productId={productId} close={() => setOpen(false)} signedIn={signedIn} share={{ onShare, copied: shareCopied }} />;
  const toggle = () => { setAsked(true); setOpen(value => !value); };
  if (wide) return (
    <AnchoredMenu align="left" width={320} className="max-h-[70vh] overflow-y-auto !bg-tea-elevated px-4 pb-1 pt-3" open={open} onOpenChange={setOpen} trigger={menu => (
      <button ref={menu.ref} type="button" className={className} data-active={kept} aria-label={kept ? 'Collect, kept' : 'Collect'} aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
        {children}
      </button>
    )}>
      {() => (
        <>
          <p className="shrink-0 truncate pb-2 font-display text-ui-18 text-tea-text">{name}</p>
          {list}
        </>
      )}
    </AnchoredMenu>
  );
  return (
    <>
      <button type="button" className={className} data-active={kept} aria-label={kept ? 'Collect, kept' : 'Collect'} aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
        {children}
      </button>
      {asked && (
        <BottomSheet quiet abovePanel open={open} onOpenChange={setOpen} title={name || 'Collect'} className="save-sheet !bg-tea-bg">
          <div className="px-3" onClick={event => event.stopPropagation()}>{list}</div>
        </BottomSheet>
      )}
    </>
  );
};

// A long list can hide both a failed action and the new collection at the top.
const revealResult = (node: HTMLElement | null) => node?.scrollIntoView({ block: 'nearest' });

/** The list itself: Likes, the person's own collections, a new one, and where they live. */
const PickerRows: React.FC<{ productId: string; close: () => void; signedIn?: boolean; share?: { onShare: () => void; copied: boolean } }> = ({ productId, close, signedIn = true, share }) => {
  const queryClient = useQueryClient();
  const wide = useIsWide();
  const shelf = useCollectionShelf();
  const made = shelf.rows.filter(row => row.source === 'made');
  const liked = useAppStore(state => state.favoriteTeas.includes(productId));
  const toggleLike = useAppStore(state => state.toggleFavoriteTea);
  const [busy, setBusy] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [title, setTitle] = useState('');
  const [feedback, setFeedback] = useState<{ id: string; error?: string; confirmed?: string; included?: boolean } | null>(null);
  // A successful write and the following read have separate outcomes. If the
  // shelf still looks unchanged, offer only a read for the confirmed action.
  const changed = made.find(row => row.id === feedback?.id);
  const awaitingUpdate = Boolean(feedback?.confirmed && (!changed || Boolean(changed.product_ids?.includes(productId)) !== feedback.included));
  useEffect(() => {
    if (feedback?.confirmed && !awaitingUpdate) setFeedback(null);
  }, [feedback, awaitingUpdate]);

  const keep = () => {
    const state = useAppStore.getState();
    if (!state.favoriteTeas.includes(productId)) state.toggleFavoriteTea(productId);
  };
  const run = async <T,>(id: string, work: () => Promise<T>, slug?: string | null) => {
    setBusy(id);
    setFeedback(null);
    try {
      const result = await work();
      await queryClient.invalidateQueries({ queryKey: MY_COLLECTIONS_KEY });
      if (slug) void queryClient.invalidateQueries({ queryKey: ['public-collection', slug] });
      return result;
    } catch (err) {
      setFeedback({ id, error: err instanceof Error ? err.message : 'That did not work. Try again.' });
      return null;
    } finally {
      setBusy(null);
    }
  };
  const toggle = async (row: SavedCollectionRow, inIt: boolean) => {
    if (!inIt) keep();
    const updated = await run(row.id, () => (inIt ? removeFromMadeCollection(row.id, productId) : addToMadeCollection(row.id, productId)), row.slug);
    if (updated) setFeedback({
      id: row.id, included: !inIt,
      confirmed: inIt ? `Removed from “${row.title}”.` : `Added to “${row.title}”.`,
    });
  };
  const makeNew = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = title.trim();
    if (!name || busy !== null) return;
    keep();
    const created = await run('new', () => makeCollection({ title: name, product_ids: [productId] }));
    if (created) {
      setNaming(false);
      setTitle('');
      setFeedback({ id: created.id, included: true, confirmed: `“${name}” was created.` });
    }
  };

  const failure = (id: string) => feedback?.id === id && feedback.error && (
    <p ref={revealResult} role="alert" className="w-full py-2 text-ui-12 text-tea-error">{feedback.error}</p>
  );

  const line = 'flex min-h-12 items-center gap-2 border-t border-tea-border';
  const pick = 'flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 text-left disabled:opacity-60';
  const name = (on: boolean) => `min-w-0 truncate font-display text-ui-18 ${on ? 'text-tea-gold' : 'text-tea-text'}`;
  const mark = (on: boolean) => (on
    ? <Icons.Check className="h-4 w-4 shrink-0 text-tea-gold" aria-hidden="true" />
    : <span className="text-ui-9 uppercase leading-none tracking-[0.14em] text-tea-text-sec">Add</span>);

  return (
    <div data-testid="save-picker" className="flex w-full flex-col">
      <div className={line}>
        <button type="button" autoFocus={wide} role="menuitemcheckbox" aria-checked={liked} onClick={() => toggleLike(productId)} className={pick}>
          <span className={name(liked)}>Kept</span>
          {mark(liked)}
        </button>
      </div>
      {made.map(row => {
        const inIt = awaitingUpdate && feedback?.id === row.id
          ? Boolean(feedback.included) : row.product_ids?.includes(productId) ?? false;
        return (
          <div key={row.id} ref={feedback?.id === row.id && !feedback.error ? revealResult : undefined} className={`${line} flex-wrap`}>
            <button type="button" role="menuitemcheckbox" aria-checked={inIt} disabled={busy !== null} onClick={() => void toggle(row, inIt)} className={pick}>
              <span className={name(inIt)}>{row.title}</span>
              {mark(inIt)}
            </button>
            {row.slug && <ShareCollectionButton slug={row.slug} title={row.title} className="border-l border-tea-border pl-3" />}
            {failure(row.id)}
          </div>
        );
      })}
      {share && (
        <button type="button" role="menuitem" onClick={share.onShare} className={`${line} justify-between text-tea-text transition-colors hover:text-tea-gold`}>
          <span className="font-display text-ui-18">{share.copied ? 'Link copied' : 'Share with someone'}</span>
          <Share className="h-4 w-4 shrink-0 text-tea-gold" strokeWidth={1.2} aria-hidden="true" />
        </button>
      )}
      {!signedIn ? (
        <Link to={authPagePath('signin', `${window.location.pathname}${window.location.search}`)} onClick={close} className={`${line} justify-between text-tea-text-sec transition-colors hover:text-tea-gold`}>
          <span className={CAPS}>Sign in to make a collection</span>
          <Icons.Next className="h-3 w-3 shrink-0" aria-hidden="true" />
        </Link>
      ) : naming ? (
        <form onSubmit={makeNew} className={`${line} py-1`}>
          <input
            autoFocus
            value={title}
            onChange={event => setTitle(event.target.value)}
            maxLength={120}
            placeholder="Name the collection"
            aria-label="Collection name"
            className="h-9 min-w-0 flex-1 !border-0 !border-b !border-tea-border bg-transparent font-display text-ui-18 text-tea-text outline-none placeholder:text-tea-text-sec focus:!border-tea-gold focus:!shadow-none"
          />
          <button type="submit" disabled={busy !== null || !title.trim()} className={`min-h-tap shrink-0 px-2 ${CAPS} text-tea-gold disabled:opacity-50`}>Make</button>
        </form>
      ) : (
        <button type="button" role="menuitem" onClick={() => setNaming(true)} className={`${line} justify-between text-tea-text-sec transition-colors hover:text-tea-gold`}>
          <span className={CAPS}>New collection</span>
          <Icons.Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </button>
      )}
      {failure('new')}
      {signedIn && !busy && (shelf.isError || awaitingUpdate) && (
        <div ref={revealResult} className={`${line} justify-between py-1`}>
          <span role="status" className="min-w-0 break-words text-balance text-ui-13 text-tea-text-sec">
            {awaitingUpdate ? feedback?.confirmed : 'Collections couldn’t be refreshed.'}
          </span>
          <Button type="button" variant="quiet" disabled={shelf.isFetching} className="shrink-0" onClick={() => void shelf.refetch()}>
            Refresh list
          </Button>
        </div>
      )}
      {signedIn && <Link to="/shop?tab=collection" onClick={close} className={`${line} justify-between ${CAPS} text-tea-text-sec transition-colors hover:text-tea-text`}>
        Your collections
        <Icons.Next className="h-3 w-3 shrink-0" aria-hidden="true" />
      </Link>}
    </div>
  );
};
