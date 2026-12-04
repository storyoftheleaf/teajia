import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icons } from '../Icons';
import { BottomSheet } from '../shared/BottomSheet';
import { PickerRows } from './SaveCollectionPicker';
import { clearSaveNote, setBarMoment } from './saveNote';

/**
 * DESIGN PREVIEW, dev only (?savenote=1|2|3). Three places for the moment
 * after a tap on Save, and for the collections it leads to. Adrian picks one;
 * the other two and this switch are then deleted.
 *
 *   1  In the row: a line opens under the tea's own row, and the collections
 *      open there too, so nothing covers the tea just saved.
 *   2  The dock: a band in the bottom bar's own material sits on top of it,
 *      and the collections rise from it as a sheet titled with the tea.
 *   3  The drawer: the shop's top bar opens its drawer on the tea just saved,
 *      and the collections are cells in that drawer.
 */
interface Props {
  variant: 1 | 2 | 3;
  noteKey: string;
  productId: string;
  name: string;
  noted: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  trigger: (ref: React.Ref<HTMLButtonElement>) => React.ReactNode;
}

const CAPS = 'text-ui-10 uppercase tracking-[0.18em]';

export const SaveMomentPreview: React.FC<Props> = ({ variant, noteKey, productId, name, noted, open, setOpen, trigger }) => {
  const button = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);

  // Option 1 lives in the row's own slot, under the tea.
  const [slot, setSlot] = useState<Element | null>(null);
  useLayoutEffect(() => {
    if (variant === 1) setSlot(button.current?.closest('[data-tea-ledger-row]')?.querySelector('[data-save-slot]') ?? null);
  }, [variant, noted, open]);

  // Option 3 hands the moment to the shop's top bar.
  useEffect(() => {
    if (variant !== 3) return undefined;
    if (noted || open) setBarMoment({ key: noteKey, productId, name, picking: open, pick: setOpen, dismiss: clearSaveNote });
    else setBarMoment(null, noteKey);
    return undefined;
  }, [variant, noted, open, noteKey, productId, name, setOpen]);
  useEffect(() => () => setBarMoment(null, noteKey), [noteKey]);

  const inRow = variant === 1 && slot && (noted || open) && createPortal(
    <div
      className="-mt-2 animate-[fadeIn_0.2s_ease-out] cursor-default pb-1.5 pl-16 motion-reduce:animate-none"
      onClick={event => event.stopPropagation()}
      onKeyDown={event => event.stopPropagation()}
    >
      {open ? (
        <>
          <div className="flex items-center justify-between">
            <span className={`${CAPS} text-tea-gold`}>Put it in a collection</span>
            <button type="button" onClick={close} className={`min-h-tap pl-4 ${CAPS} text-tea-text-sec hover:text-tea-text`}>Done</button>
          </div>
          <PickerRows productId={productId} close={close} look="ledger" />
        </>
      ) : (
        <div role="status" className="flex items-center gap-3">
          <span aria-hidden="true" className="h-px w-5 bg-tea-gold" />
          <span className={`${CAPS} text-tea-gold`}>Saved</span>
          <button type="button" onClick={() => setOpen(true)} className={`inline-flex min-h-tap items-center gap-1 ${CAPS} text-tea-text-sec hover:text-tea-text`}>
            Add to a collection
            <Icons.Next className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>,
    slot,
  );

  const dock = variant === 2 && (
    <>
      {noted && !open && createPortal(
        <div role="status" className="cart-toast fixed z-toast bottom-nav-gap animate-[fadeIn_0.24s_ease-out] motion-reduce:animate-none lg:bottom-8 lg:left-auto lg:right-8 lg:w-96" onClick={event => event.stopPropagation()}>
          <div className="cart-toast-band flex items-stretch">
            <span className="min-w-0 flex-1 px-5 py-3">
              <span className={`block ${CAPS} text-tea-gold`}>Saved</span>
              <span className="mt-1 block truncate font-display text-ui-15 text-tea-text">{name}</span>
            </span>
            <button type="button" onClick={() => setOpen(true)} className={`flex shrink-0 items-center gap-1.5 border-l border-tea-border px-4 ${CAPS} text-tea-text hover:text-tea-gold`}>
              Collections
              <Icons.Next className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>,
        document.body,
      )}
      <BottomSheet open={open} onOpenChange={setOpen} title={name || 'Collections'} description="Saved. Put it in a collection" className="lg:!bottom-8 lg:!left-auto lg:!right-8 lg:!w-96 lg:!rounded-3xl lg:border">
        <div className="px-3 pb-2" onClick={event => event.stopPropagation()}>
          <PickerRows productId={productId} close={close} look="ledger" />
        </div>
      </BottomSheet>
    </>
  );

  return <>{trigger(button)}{inRow}{dock}</>;
};
